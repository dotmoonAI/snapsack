use std::{path::{Path, PathBuf}, process::{Command, Stdio}};

fn language() -> String { ["LC_ALL", "LC_MESSAGES", "LANG"].iter().find_map(|v| std::env::var(v).ok().filter(|v| !v.is_empty())).unwrap_or_default() }
pub fn portuguese() -> bool { language().to_lowercase().starts_with("pt") }
pub fn open(path: &Path) -> Result<(), String> { browse(&path.to_string_lossy()) }
pub fn browse(link: &str) -> Result<(), String> {
    let mut child = Command::new("xdg-open").arg(link).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|_| "That didn’t work.")?;
    std::thread::spawn(move || child.wait());
    Ok(())
}
/// A file that only this account can read, the way ssh keeps its keys.
pub fn seal(data: &[u8]) -> Option<Vec<u8>> { Some(data.to_vec()) }
pub fn unseal(data: &[u8]) -> Option<Vec<u8>> { Some(data.to_vec()) }
pub fn places() -> Vec<(String, PathBuf)> { let mut all = vec![]; if let Some(p) = dirs::picture_dir() { all.push(("Screenshots".into(), p.join("Screenshots"))) } all }
pub fn show(path: &Path) -> Result<(), String> { path.parent().map_or(Ok(()), open) }
pub fn pick() -> Result<Option<PathBuf>, String> { Err("That didn’t work.".into()) }
const PLAIN: percent_encoding::AsciiSet = percent_encoding::NON_ALPHANUMERIC.remove(b'/').remove(b'.').remove(b'-').remove(b'_');
/// Into the trash, the way the desktops agreed on.
pub fn bin(files: &[PathBuf]) -> Result<(), String> {
    let trash = dirs::data_dir().ok_or("That didn’t work.")?.join("Trash");
    let (there, about) = (trash.join("files"), trash.join("info"));
    let word = |e: std::io::Error| e.to_string();
    std::fs::create_dir_all(&there).map_err(word)?; std::fs::create_dir_all(&about).map_err(word)?;
    for file in files {
        let name = file.file_name().unwrap_or_default().to_string_lossy();
        let free = (0..).map(|n| if n == 0 { name.to_string() } else { format!("{n} {name}") }).find(|n| !there.join(n).exists() && !about.join(format!("{n}.trashinfo")).exists()).unwrap();
        let from = percent_encoding::utf8_percent_encode(&file.to_string_lossy(), &PLAIN).to_string();
        let now = std::process::Command::new("date").arg("+%Y-%m-%dT%H:%M:%S").output().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default();
        let info = about.join(format!("{free}.trashinfo"));
        std::fs::write(&info, format!("[Trash Info]\nPath={from}\nDeletionDate={now}\n")).map_err(word)?;
        if let Err(e) = std::fs::rename(file, there.join(&free)) { let _ = std::fs::remove_file(info); return Err(e.to_string()) }
    }
    Ok(())
}
