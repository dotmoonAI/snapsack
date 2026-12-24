//! Your screenshots, and what is known about them. The pictures stay where they are and are never changed, until you clear the sack. What the server said
//! about each one is a line in one small file on this computer.
use crate::{account, os, update::OFFLINE, words, App, Reply};
use base64::{prelude::BASE64_STANDARD, Engine};
use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage, ImageReader};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::HashMap, fs, io::{BufRead, BufReader, Write}, path::{Path, PathBuf}, sync::{atomic::{AtomicUsize, Ordering::SeqCst}, Mutex}, time::{Duration, UNIX_EPOCH}};
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize)]
pub struct Shot { pub id: String, pub name: String, pub time: u64, pub wide: u32, pub high: u32, pub seen: Option<Value>, #[serde(skip)] pub path: PathBuf }
#[derive(Clone, Serialize)]
pub struct Place { pub name: String, pub path: PathBuf, pub on: bool }
#[derive(Clone, Default)]
struct Known { size: Option<(u32, u32)>, seen: Option<Value> }
pub struct Shots { data: PathBuf, known: Mutex<HashMap<String, Known>>, all: Mutex<HashMap<String, Shot>> }

const FILE: &str = "seen.jsonl";
const KINDS: [&str; 5] = ["png", "jpg", "jpeg", "webp", "bmp"];
fn kind(path: &Path) -> Option<&'static str> { let end = path.extension()?.to_str()?.to_lowercase(); KINDS.iter().find(|k| **k == end).copied() }

impl Shots {
    pub fn open(data: &Path) -> Self {
        let mut known: HashMap<String, Known> = HashMap::new();
        let mut lines = 0;
        if let Ok(file) = fs::File::open(data.join(FILE)) {
            for said in BufReader::new(file).lines().map_while(Result::ok).filter_map(|l| serde_json::from_str::<Value>(&l).ok()) {
                let Some(id) = said["id"].as_str() else { continue };
                lines += 1;
                let one = known.entry(id.into()).or_default();
                if let (Some(w), Some(h)) = (said["wide"].as_u64(), said["high"].as_u64()) { one.size = Some((w as u32, h as u32)) }
                if said["seen"].is_object() { one.seen = Some(said["seen"].clone()) }
            }
        }
        let shots = Shots { data: data.into(), known: Mutex::new(known), all: Mutex::default() };
        // Now and then the file is written again without the lines that say the same twice.
        if lines > 200 && lines > shots.known.lock().unwrap().len() * 3 { let _ = shots.tidy(); }
        shots
    }
    fn tidy(&self) -> std::io::Result<()> {
        let text: String = self.known.lock().unwrap().iter().map(|(id, k)| line(id, k.size, k.seen.as_ref())).collect();
        let next = self.data.join("seen.next");
        fs::write(&next, text)?;
        fs::rename(next, self.data.join(FILE))
    }
    fn write(&self, lines: &str) { if !lines.is_empty() { let _ = fs::OpenOptions::new().create(true).append(true).open(self.data.join(FILE)).and_then(|mut f| f.write_all(lines.as_bytes())); } }

    /// Goes through the folders. New ones are measured, a few at a time.
    pub fn list(&self, places: &[Place]) -> Vec<Shot> {
        let mut found: HashMap<String, Shot> = HashMap::new();
        for place in places.iter().filter(|p| p.on) {
            for file in walkdir::WalkDir::new(&place.path).max_depth(5).into_iter().filter_entry(|e| e.depth() == 0 || !e.file_name().to_string_lossy().starts_with('.')).flatten().filter(|e| e.file_type().is_file() && kind(e.path()).is_some()) {
                let Ok(about) = file.metadata() else { continue };
                let time = about.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
                let id = name_of(file.path(), time, about.len());
                found.entry(id.clone()).or_insert(Shot { id, name: file.file_name().to_string_lossy().into(), time, wide: 0, high: 0, seen: None, path: file.into_path() });
            }
        }
        let mut shots: Vec<Shot> = found.into_values().collect();
        { let known = self.known.lock().unwrap(); for s in &mut shots { if let Some(k) = known.get(&s.id) { (s.wide, s.high) = k.size.unwrap_or_default(); s.seen = k.seen.clone(); } } }
        let new: Vec<&mut Shot> = shots.iter_mut().filter(|s| s.wide == 0).collect();
        if !new.is_empty() {
            let (jobs, next) = (new.into_iter().map(Mutex::new).collect::<Vec<_>>(), AtomicUsize::new(0));
            std::thread::scope(|all| for _ in 0..8.min(jobs.len()) { all.spawn(|| while let Some(job) = jobs.get(next.fetch_add(1, SeqCst)) { let mut s = job.lock().unwrap(); if let Ok(size) = measure(&s.path) { (s.wide, s.high) = size } }); });
            let (mut known, mut lines) = (self.known.lock().unwrap(), String::new());
            for s in jobs.into_iter().map(|j| j.into_inner().unwrap()).filter(|s| s.wide > 0) { known.entry(s.id.clone()).or_default().size = Some((s.wide, s.high)); lines += &line(&s.id, Some((s.wide, s.high)), None); }
            self.write(&lines);
        }
        // What can't be measured is no picture, or not all of it is there yet.
        shots.retain(|s| s.wide > 0 && s.high > 0);
        shots.sort_by(|a, b| b.time.cmp(&a.time));
        *self.all.lock().unwrap() = shots.iter().map(|s| (s.id.clone(), s.clone())).collect();
        shots
    }
    pub fn one(&self, id: &str) -> Option<Shot> { let mut shot = self.all.lock().unwrap().get(id).cloned()?; if let Some(k) = self.known.lock().unwrap().get(id) { shot.seen = k.seen.clone() } Some(shot) }
    fn learn(&self, id: &str, seen: Value) { self.write(&line(id, None, Some(&seen))); self.known.lock().unwrap().entry(id.into()).or_default().seen = Some(seen); }
    pub fn forget(&self) -> std::io::Result<()> { for k in self.known.lock().unwrap().values_mut() { k.seen = None } let _ = fs::remove_dir_all(self.data.join("small")); self.tidy() }

    pub fn clear(&self, ids: &[String], bin: impl Fn(&[PathBuf]) -> Reply<()>) -> Reply<()> {
        let shots: Vec<Shot> = { let all = self.all.lock().unwrap(); ids.iter().filter_map(|id| all.get(id).cloned()).filter(|s| s.path.is_file()).collect() };
        if shots.is_empty() { return Ok(()) }
        let went = bin(&shots.iter().map(|s| s.path.clone()).collect::<Vec<_>>());
        // Some can still be there, when another app holds on to them. Those keep what is known.
        for s in shots.iter().filter(|s| !s.path.exists()) { self.known.lock().unwrap().remove(&s.id); let _ = fs::remove_file(self.data.join("small").join(format!("{}.jpg", s.id))); }
        let _ = self.tidy();
        went
    }
    /// A picture for the page, `/small/id` or `/full/id`.
    pub fn picture(&self, path: &str) -> Option<(&'static str, Vec<u8>)> {
        let (size, id) = path.trim_start_matches('/').split_once('/')?;
        let shot = self.one(id)?;
        if size == "full" { return Some((match kind(&shot.path)? { "png" => "image/png", "webp" => "image/webp", "bmp" => "image/bmp", _ => "image/jpeg" }, fs::read(&shot.path).ok()?)) }
        let file = self.data.join("small").join(format!("{id}.jpg"));
        if let Ok(bytes) = fs::read(&file) { return Some(("image/jpeg", bytes)) }
        let bytes = shrink(&shot.path, 720, 82).ok()?;
        let _ = fs::create_dir_all(self.data.join("small"));
        // Two may do the same one at the same time. Nobody ever reads half of it.
        let next = file.with_extension(format!("{:?}", std::thread::current().id()).replace(['(', ')'], ""));
        if fs::write(&next, &bytes).is_ok() { let _ = fs::rename(&next, &file); }
        Some(("image/jpeg", bytes))
    }
}
fn line(id: &str, size: Option<(u32, u32)>, seen: Option<&Value>) -> String { let mut one = json!({ "id": id }); if let Some((w, h)) = size { one["wide"] = w.into(); one["high"] = h.into(); } if let Some(seen) = seen { one["seen"] = seen.clone(); } format!("{one}\n") }
/// The same picture always has the same name here, and says nothing about the file.
fn name_of(path: &Path, time: u64, long: u64) -> String { Sha256::digest(format!("{}\n{time}\n{long}", path.to_string_lossy())).iter().take(12).map(|b| format!("{b:02x}")).collect() }
fn measure(path: &Path) -> image::ImageResult<(u32, u32)> { ImageReader::open(path)?.with_guessed_format()?.into_dimensions() }
/// A small copy, as a JPEG that is at most this long.
pub fn shrink(path: &Path, most: u32, good: u8) -> image::ImageResult<Vec<u8>> {
    let mut open = ImageReader::open(path)?.with_guessed_format()?;
    let mut limits = image::Limits::default(); limits.max_alloc = Some(1 << 30); open.limits(limits);
    let mut full = open.decode()?;
    let long = full.width().max(full.height());
    if long > most { let k = most as f64 / long as f64; let side = |n: u32| ((n as f64 * k).round() as u32).max(1); let (w, h) = (side(full.width()), side(full.height())); if long > most * 2 { full = full.thumbnail_exact(w * 2, h * 2) } full = full.resize_exact(w, h, FilterType::CatmullRom); }
    // See-through parts turn white, the way most apps show them.
    let flat = if full.color().has_alpha() { let mut on = image::RgbImage::from_pixel(full.width(), full.height(), image::Rgb([255; 3])); for (to, from) in on.pixels_mut().zip(full.to_rgba8().pixels()) { let a = from[3] as u32; for i in 0..3 { to[i] = ((from[i] as u32 * a + 255 * (255 - a)) / 255) as u8 } } on } else { full.to_rgb8() };
    let mut out = vec![];
    DynamicImage::ImageRgb8(flat).write_with_encoder(JpegEncoder::new_with_quality(&mut out, good))?;
    Ok(out)
}

/// Where screenshots usually are, and where you said.
pub fn places(settings: &Value) -> Vec<Place> {
    let mut all: Vec<(String, PathBuf)> = os::places().into_iter().filter(|(_, p)| p.is_dir()).collect();
    if let Ok(only) = std::env::var("SNAPSACK_PLACE") { if cfg!(feature = "driven") { all = vec![("Screenshots".into(), only.into())] } }
    for path in settings["added"].as_array().into_iter().flatten().filter_map(|p| p.as_str()).map(PathBuf::from) { all.push((path.file_name().map_or_else(|| path.to_string_lossy().into(), |n| n.to_string_lossy().into()), path)) }
    let mut places: Vec<Place> = vec![];
    for (name, path) in all { if !places.iter().any(|p| p.path == path) { let on = settings["places"][path.to_string_lossy().as_ref()] != false; places.push(Place { name, path, on }) } }
    places
}

/// Asks our server something. It says what went wrong in one word.
async fn wish(app: &AppHandle, wish: Value, patience: u64) -> Reply<Value> {
    let pass = account::pass(app).await?;
    let answer = account::http()?.post(format!("{}/functions/v1/snapsack", account::server())).header("apikey", account::KEY).bearer_auth(pass).timeout(Duration::from_secs(patience)).json(&wish).send().await.map_err(|_| OFFLINE)?;
    let status = answer.status().as_u16();
    let said: Value = answer.json().await.unwrap_or_default();
    if status < 400 { return Ok(said) }
    Err(match said["error"].as_str() { Some("signin") => "Sign in first.", Some(why) => why, None => "That didn’t work." }.into())
}
/// Lets the server look at one, once, and keeps what it said.
#[tauri::command]
pub async fn look(app: AppHandle, id: String) -> Reply<Value> {
    let shot = app.state::<App>().shots.one(&id).ok_or("It’s gone.")?;
    if let Some(seen) = shot.seen { return Ok(seen) }
    let small = tauri::async_runtime::spawn_blocking(move || shrink(&shot.path, 1400, 74)).await.map_err(|e| e.to_string())?.map_err(|_| "That didn’t work.")?;
    let seen = wish(&app, json!({ "do": "look", "tongue": if app.state::<App>().portuguese { "pt" } else { "en" }, "picture": format!("data:image/jpeg;base64,{}", BASE64_STANDARD.encode(small)) }), 60).await?;
    if !seen.is_object() || seen["about"].as_str().unwrap_or("").is_empty() { return Err("That didn’t work.".into()) }
    app.state::<App>().shots.learn(&id, seen.clone());
    Ok(seen)
}
/// Moves the files to the bin of this computer, where you can still get them back, and forgets what was on them. Only files that are in the list.
#[tauri::command(async)]
pub fn clear(app: AppHandle, ids: Vec<String>) -> Reply<bool> { app.state::<App>().shots.clear(&ids, os::bin).map(|_| true) }
/// What somebody means, or which one it is. No picture goes with it.
#[tauri::command]
pub async fn ask(app: AppHandle, wish: Value) -> Reply<Value> { if matches!(wish["do"].as_str(), Some("plan" | "pick")) { self::wish(&app, wish, 20).await } else { Err("That didn’t work.".into()) } }
#[tauri::command(async)]
pub fn show(app: AppHandle, id: String) -> Reply<()> { let shot = app.state::<App>().shots.one(&id).filter(|s| s.path.is_file()).ok_or("It’s gone.")?; os::show(&shot.path) }
#[tauri::command(async)]
pub fn forget(app: AppHandle) -> Reply<()> { app.state::<App>().shots.forget().map_err(words) }

#[cfg(test)]
mod tests {
    use super::*;
    fn paint(path: &Path, w: u32, h: u32) { image::RgbaImage::from_fn(w, h, |x, y| image::Rgba([(x % 256) as u8, (y % 256) as u8, 90, if x < w / 2 { 255 } else { 0 }])).save(path).unwrap() }
    #[test]
    fn finds_measures_and_remembers() {
        let (home, data) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let deep = home.path().join("2026-12"); fs::create_dir(&deep).unwrap(); fs::create_dir(home.path().join(".hidden")).unwrap();
        paint(&home.path().join("a.png"), 1600, 900); paint(&deep.join("Captura de tela é.PNG"), 412, 860); paint(&home.path().join(".hidden/no.png"), 20, 20);
        fs::write(home.path().join("broken.png"), "nothing").unwrap(); fs::write(home.path().join("note.txt"), "x").unwrap();
        let places = [Place { name: "x".into(), path: home.path().into(), on: true }];
        let shots = Shots::open(data.path());
        let all = shots.list(&places);
        assert_eq!(all.len(), 2);
        let a = all.iter().find(|s| s.name == "a.png").unwrap();
        assert_eq!((a.wide, a.high), (1600, 900));
        shots.learn(&a.id, json!({ "about": "A page" }));
        // The next start still knows it, also when a line is broken.
        shots.write("{\"id\":\"half");
        let again = Shots::open(data.path());
        let all = again.list(&places);
        assert_eq!(all.iter().find(|s| s.name == "a.png").unwrap().seen.as_ref().unwrap()["about"], "A page");
        assert!(all.iter().any(|s| s.name.contains('é') && s.seen.is_none()));
        // Small and full pictures, and nothing else.
        let (kind, small) = again.picture(&format!("/small/{}", a.id)).unwrap();
        let size = image::load_from_memory(&small).unwrap();
        assert_eq!((kind, size.width(), size.height()), ("image/jpeg", 720, 405));
        assert!(size.to_rgb8().get_pixel(700, 200)[0] > 245, "see-through turns white");
        assert_eq!(again.picture(&format!("/full/{}", a.id)).unwrap().1, fs::read(home.path().join("a.png")).unwrap());
        for no in ["/small/../../seen.jsonl", "/full/nothing", "/", "/small"] { assert!(again.picture(no).is_none(), "{no}") }
        again.forget().unwrap();
        assert!(Shots::open(data.path()).list(&places).iter().all(|s| s.seen.is_none() && s.wide > 0));
        assert_eq!(again.list(&[Place { on: false, ..places[0].clone() }]).len(), 0);
    }
    #[test]
    fn clears_only_what_you_said() {
        let (home, data) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        for name in ["a.png", "b.png", "held.png"] { paint(&home.path().join(name), 40, 30) }
        fs::write(home.path().join("note.txt"), "x").unwrap();
        let places = [Place { name: "x".into(), path: home.path().into(), on: true }];
        let shots = Shots::open(data.path());
        let all = shots.list(&places);
        for s in &all { shots.learn(&s.id, json!({ "about": s.name })) }
        let id = |name: &str| all.iter().find(|s| s.name == name).unwrap().id.clone();
        let went = shots.clear(&[id("a.png"), id("held.png"), "nothing".into(), "../note.txt".into()], |files| { assert_eq!(files.len(), 2); for f in files.iter().filter(|f| !f.ends_with("held.png")) { fs::remove_file(f).unwrap() } Err("held".into()) });
        assert!(went.is_err());
        let left = Shots::open(data.path()).list(&places);
        let mut names: Vec<_> = left.iter().map(|s| (s.name.as_str(), s.seen.is_some())).collect(); names.sort();
        assert_eq!(names, [("b.png", true), ("held.png", true)]);
        assert!(!fs::read_to_string(data.path().join(FILE)).unwrap().contains(&id("a.png")));
    }
    #[test]
    fn keeps_your_folders() {
        let here = tempfile::tempdir().unwrap();
        let path = here.path().to_string_lossy().to_string();
        let mine = |s: Value| places(&s).into_iter().find(|p| p.path == here.path()).map(|p| p.on);
        assert_eq!(mine(json!({})), None);
        assert_eq!(mine(json!({ "added": [path, path] })), Some(true));
        assert_eq!(mine(json!({ "added": [path], "places": { path.clone(): false } })), Some(false));
    }
}
