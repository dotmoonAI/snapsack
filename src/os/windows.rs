use std::path::{Path, PathBuf};
use windows::{core::{w, GUID, HSTRING}, Win32::{Foundation::*, Globalization::GetUserDefaultUILanguage, Security::Cryptography::*, System::Com::*, UI::{Shell::*, WindowsAndMessaging::{GetForegroundWindow, SW_SHOWNORMAL}}}};

pub fn portuguese() -> bool { (unsafe { GetUserDefaultUILanguage() }) & 0x3ff == 0x16 }
pub fn open(path: &Path) -> Result<(), String> { browse(&path.to_string_lossy()) }
pub fn browse(link: &str) -> Result<(), String> {
    let went = unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(link), None, None, SW_SHOWNORMAL) };
    if went.0 as usize > 32 { Ok(()) } else { Err("That didn’t work.".into()) }
}
/// Locked by Windows, so that only this account on this computer can open it.
pub fn seal(data: &[u8]) -> Option<Vec<u8>> { locked(data, true) }
pub fn unseal(data: &[u8]) -> Option<Vec<u8>> { locked(data, false) }
fn locked(data: &[u8], seal: bool) -> Option<Vec<u8>> {
    let from = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
    let mut to = CRYPT_INTEGER_BLOB::default();
    unsafe {
        if seal { CryptProtectData(&from, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut to).ok()? } else { CryptUnprotectData(&from, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut to).ok()? }
        let out = std::slice::from_raw_parts(to.pbData, to.cbData as usize).to_vec();
        LocalFree(Some(HLOCAL(to.pbData as *mut _)));
        Some(out)
    }
}

/// Where Windows, OneDrive, the Game Bar and ShareX put them.
pub fn places() -> Vec<(String, PathBuf)> {
    let mut all: Vec<(String, PathBuf)> = vec![];
    let mut add = |name: &str, path: Option<PathBuf>| if let Some(path) = path { if !all.iter().any(|(_, p)| *p == path) { all.push((name.into(), path)) } };
    add("Screenshots", known(&FOLDERID_Screenshots));
    add("Screenshots", dirs::picture_dir().map(|p| p.join("Screenshots")));
    add("OneDrive", std::env::var_os("OneDrive").map(|p| PathBuf::from(p).join("Pictures\\Screenshots")));
    add("Game Bar", dirs::video_dir().map(|p| p.join("Captures")));
    add("ShareX", dirs::document_dir().map(|p| p.join("ShareX\\Screenshots")));
    add("Lightshot", dirs::picture_dir().map(|p| p.join("Lightshot")));
    all
}
fn known(which: &GUID) -> Option<PathBuf> { unsafe { let at = SHGetKnownFolderPath(which, KF_FLAG_DEFAULT, None).ok()?; let path = at.to_string().ok(); CoTaskMemFree(Some(at.0 as *const _)); path.map(PathBuf::from) } }
/// Opens the folder with this file marked.
pub fn show(path: &Path) -> Result<(), String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let item = ILCreateFromPathW(&HSTRING::from(path));
        if item.is_null() { return Err("It’s gone.".into()) }
        let went = SHOpenFolderAndSelectItems(item, None, 0);
        ILFree(Some(item));
        went.map_err(|_| "That didn’t work.".into())
    }
}
/// Asks for a folder with the window that Windows has for that.
pub fn pick() -> Result<Option<PathBuf>, String> {
    std::thread::spawn(|| unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let ask = || -> windows::core::Result<PathBuf> {
            let window: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            window.SetOptions(window.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
            window.Show(Some(GetForegroundWindow()))?;
            let at = window.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let path = PathBuf::from(at.to_hstring().to_os_string());
            CoTaskMemFree(Some(at.0 as *const _));
            Ok(path)
        };
        // Closing it without an answer is an answer too.
        Ok(ask().ok())
    }).join().unwrap_or(Err("That didn’t work.".into()))
}
/// Into the Recycle Bin. Where there is none, Windows asks before anything is gone for good.
pub fn bin(files: &[PathBuf]) -> Result<(), String> {
    let files = files.to_vec();
    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let went = || -> windows::core::Result<()> {
            let work: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
            work.SetOperationFlags(FOFX_RECYCLEONDELETE | FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING | FOF_SILENT | FOF_NOERRORUI)?;
            for file in &files { if let Ok(item) = SHCreateItemFromParsingName::<_, _, IShellItem>(&HSTRING::from(file.as_path()), None) { work.DeleteItem(&item, None)?; } }
            work.PerformOperations()
        };
        went().map_err(|_| "That didn’t work.".to_string())
    }).join().unwrap_or(Err("That didn’t work.".into()))
}
