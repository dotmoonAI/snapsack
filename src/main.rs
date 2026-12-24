#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod account;
mod chain;
mod os;
mod shots;
mod update;

use notify::{RecursiveMode, Watcher};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, sync::{mpsc, Mutex}, time::{Duration, Instant}};
use tauri::{http::Response, AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

type Reply<T> = Result<T, String>;
pub fn words(e: std::io::Error) -> String {
    use std::io::ErrorKind::*;
    match e.kind() { NotFound => "It’s gone.", PermissionDenied => "I’m not allowed to do that here.", StorageFull => "There’s no room left on this disk.", _ => "That didn’t work." }.into()
}

pub struct App { data: PathBuf, settings: Mutex<Value>, shots: shots::Shots, watcher: Mutex<Option<notify::RecommendedWatcher>>, portuguese: bool, next: Mutex<Option<PathBuf>>, account: account::Account, chain: chain::Chain }
impl App {
    #[cfg(test)]
    fn bare(data: PathBuf) -> Self { App { shots: shots::Shots::open(&data), account: account::Account::open(&data), data, settings: Mutex::new(json!({})), watcher: Mutex::default(), portuguese: false, next: Mutex::default(), chain: Default::default() } }
    fn places(&self) -> Vec<shots::Place> { shots::places(&self.settings.lock().unwrap()) }
    /// Nothing is read before you say that it may look.
    fn may(&self) -> bool { self.settings.lock().unwrap()["may"] == true }
}

#[tauri::command(async)]
fn start(state: State<App>) -> Value { let folders = state.places(); let settings = state.settings.lock().unwrap().clone(); json!({ "settings": settings, "portuguese": state.portuguese, "version": env!("CARGO_PKG_VERSION"), "updated": update::spot(std::env::args()).is_some(), "account": state.account.name(), "shots": if state.may() { state.shots.list(&folders) } else { vec![] }, "folders": folders, "allowed": "yes" }) }
#[tauri::command(async)]
fn shots(state: State<App>) -> Value { let folders = state.places(); json!({ "shots": if state.may() { state.shots.list(&folders) } else { vec![] }, "folders": folders }) }
#[tauri::command]
fn set(state: State<App>, name: String, value: Value) {
    let mut all = state.settings.lock().unwrap();
    all[name] = value;
    let _ = fs::write(state.data.join("settings.json"), all.to_string());
}
/// Turns a folder on or off.
#[tauri::command(async)]
fn place(app: AppHandle, path: String, on: bool) { let mut places = app.state::<App>().settings.lock().unwrap()["places"].clone(); if !places.is_object() { places = json!({}) } places[path] = on.into(); set(app.state(), "places".into(), places); watch(&app); }
/// Asks you for one more folder. It says false when you changed your mind.
#[tauri::command(async)]
fn add_place(app: AppHandle) -> Reply<bool> {
    // Nobody can press a button of Windows in a test.
    let path = match std::env::var("SNAPSACK_PICK") { Ok(path) if cfg!(feature = "driven") => PathBuf::from(path), _ => match os::pick()? { Some(path) => path, None => return Ok(false) } };
    if !path.is_dir() { return Err("It’s gone.".into()) }
    let mut added: Vec<Value> = app.state::<App>().settings.lock().unwrap()["added"].as_array().cloned().unwrap_or_default();
    let path = path.to_string_lossy().to_string();
    if !added.iter().any(|p| p == path.as_str()) { added.push(path.clone().into()); set(app.state(), "added".into(), added.into()); }
    place(app, path, true);
    Ok(true)
}
#[tauri::command(async)]
fn browse(link: String) -> Reply<()> { if link.starts_with("https://") { os::browse(&link) } else { Err("That didn’t work.".into()) } }

/// Says when there is a new screenshot, but not more than a few times a second.
fn watch(app: &AppHandle) {
    let (state, (tell, hear), handle) = (app.state::<App>(), mpsc::channel(), app.clone());
    let watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| if event.is_ok_and(|e| !e.kind.is_access()) { let _ = tell.send(()); });
    let Ok(mut watcher) = watcher else { return };
    for place in state.places().iter().filter(|p| p.on) { let _ = watcher.watch(Path::new(&place.path), RecursiveMode::Recursive); }
    *state.watcher.lock().unwrap() = Some(watcher);
    std::thread::spawn(move || while hear.recv().is_ok() {
        let from = Instant::now();
        while from.elapsed() < Duration::from_millis(900) && hear.recv_timeout(Duration::from_millis(160)).is_ok() {}
        // A picture is only whole a moment after it shows up.
        std::thread::sleep(Duration::from_millis(250));
        let _ = handle.emit_to("main", "changed", ());
    });
}

/// The version that is newer than this one, if there is one.
#[tauri::command]
async fn newest() -> Reply<Option<String>> { Ok(update::newer().await?.map(|n| n.version)) }
/// Brings the newest version and puts it where this one is. It runs from the next start on.
#[tauri::command]
async fn renew(app: AppHandle, state: State<'_, App>) -> Reply<()> {
    let new = update::newer().await?.ok_or("You have the newest.")?;
    let file = update::bring(&new, |far| { let _ = app.emit_to("main", "far", far); }).await?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    update::swap(&exe, &file)?;
    // From now on this one goes by another name, so remember the right one.
    *state.next.lock().unwrap() = Some(exe);
    Ok(())
}
/// Makes room for the version that was just put in place. It opens exactly where this one stands.
#[tauri::command]
fn reopen(app: AppHandle, state: State<App>) -> Reply<()> {
    let Some(exe) = state.next.lock().unwrap().clone() else { return Ok(()) };
    let spot = app.get_webview_window("main").and_then(|w| { let (at, size) = (w.outer_position().ok()?, w.inner_size().ok()?); Some((at.x, at.y, size.width, size.height, w.is_maximized().unwrap_or(false))) }).unwrap_or_default();
    std::process::Command::new(exe).arg(update::flag(spot)).env("SNAPSACK_AFTER", std::process::id().to_string()).spawn().map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}
/// The window waits until the page is drawn, so that you never see it empty.
#[tauri::command]
fn shown(app: AppHandle) { appear(&app) }
fn appear(app: &AppHandle) { if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.unminimize(); let _ = window.set_focus(); } }

/// Lets the tests on Linux look inside the page. Windows has this built in. Never in the app we ship.
#[cfg(all(feature = "driven", unix))]
fn driven(app: AppHandle) {
    use std::{io::{Read, Write}, net::TcpListener};
    let door = TcpListener::bind("127.0.0.1:9222").expect("the test needs port 9222");
    for mut line in door.incoming().flatten() {
        let mut code = String::new();
        let _ = line.read_to_string(&mut code);
        let mut answer = String::from("null");
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.eval(format!("window.said=null;(async()=>{{{code}\n}})().then(v=>{{window.said={{ok:v??null}}}},e=>{{window.said={{error:String(e)}}}})"));
            for _ in 0..400 {
                let (send, hear) = mpsc::channel();
                let _ = window.eval_with_callback("window.said", move |said| { let _ = send.send(said); });
                answer = hear.recv_timeout(Duration::from_secs(3)).unwrap_or_default();
                if answer.starts_with('{') { break }
                std::thread::sleep(Duration::from_millis(20));
            }
        }
        let _ = line.write_all(answer.as_bytes());
    }
}

const PEACH: tauri::window::Color = tauri::window::Color(253, 216, 192, 255);
fn main() {
    // Started by an AI app: then it only passes on what that one wants.
    if std::env::args().nth(1).as_deref() == Some("--mcp") { return chain::bridge() }
    update::clean_up();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| appear(app)))
        .register_asynchronous_uri_scheme_protocol("shot", |context, request, answer| {
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let reply = match app.state::<App>().shots.picture(request.uri().path()) {
                    // Only this window can ask, and it needs to read the picture to copy it.
                    Some((kind, bytes)) => Response::builder().header("content-type", kind).header("access-control-allow-origin", "*").header("cache-control", "max-age=31536000, immutable").body(bytes),
                    None => Response::builder().status(404).body(vec![]),
                };
                if let Ok(reply) = reply { answer.respond(reply) }
            });
        })
        .invoke_handler(tauri::generate_handler![start, shots, set, place, add_place, browse, newest, renew, reopen, shown, shots::look, shots::ask, shots::show, shots::forget, shots::clear, chain::chain, chain::chained, account::sign_in, account::sign_in_stop, account::sign_out])
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            fs::create_dir_all(&data)?;
            let settings = fs::read(data.join("settings.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).filter(Value::is_object).unwrap_or_else(|| json!({}));
            app.manage(App { settings: Mutex::new(settings), portuguese: os::portuguese(), shots: shots::Shots::open(&data), account: account::Account::open(&data), data, watcher: Mutex::default(), next: Mutex::default(), chain: Default::default() });
            let mut args = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --disable-background-networking --autoplay-policy=no-user-gesture-required");
            if cfg!(feature = "driven") { args += " --remote-debugging-port=9222 --remote-allow-origins=*" }
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Snapsack").inner_size(1200.0, 750.0).min_inner_size(480.0, 420.0).center().visible(false)
                .decorations(false).shadow(true).background_color(PEACH)
                .additional_browser_args(&args)
                .on_navigation(|url| url.host_str() == Some("tauri.localhost") || url.scheme() == "tauri")
                .build()?;
            if let Some((x, y, w, h, full)) = update::spot(std::env::args()).filter(|s| s.2 > 200 && s.3 > 200) {
                let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
                let _ = window.set_size(tauri::PhysicalSize::new(w, h));
                if full { let _ = window.maximize(); }
            }
            // But it never waits for long. An app that runs and shows nothing is worse than an empty window.
            let late = app.handle().clone();
            std::thread::spawn(move || { std::thread::sleep(Duration::from_secs(4)); if late.get_webview_window("main").is_some_and(|w| !w.is_visible().unwrap_or(false)) { appear(&late) } });
            watch(app.handle());
            if app.state::<App>().settings.lock().unwrap()["chain"] == true { let _ = chain::listen(app.handle()); }
            tauri::async_runtime::spawn(account::check(app.handle().clone()));
            #[cfg(all(feature = "driven", unix))]
            { let handle = app.handle().clone(); std::thread::spawn(move || driven(handle)); }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Snapsack could not start");
}
