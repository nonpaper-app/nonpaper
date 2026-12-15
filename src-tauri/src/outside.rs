//! Files linked from a project without copying them. A path written in a project is not enough to open it
//! (the project may come from someone else): only files this writer picked in the system's dialog, on this
//! computer, are opened. The list of those is kept in the app's data folder, and the dialog is the only way in.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// Documents, pictures, sound and video: kinds that other programs read, not run. Anything else is only shown in its folder.
const DOCUMENTS: &[&str] = &[
  "pdf", "epub", "doc", "docx", "odt", "rtf", "txt", "md", "pages", "tex", "xls", "xlsx", "ods", "csv", "numbers", "ppt", "pptx", "odp", "key",
  "fountain", "fdx", "opml", "bib", "scriv", "non", "png", "jpg", "jpeg", "gif", "webp", "tif", "tiff", "heic", "bmp", "psd", "afphoto", "afdesign",
  "indd", "kra", "xcf", "mp3", "m4a", "wav", "ogg", "flac", "aac", "aiff", "mp4", "m4v", "mov", "mkv", "webm", "avi",
];

fn is_document(path: &Path) -> bool {
  path.extension().and_then(|e| e.to_str()).map(|e| DOCUMENTS.contains(&e.to_lowercase().as_str())).unwrap_or(false)
}

fn read_list(file: &Path) -> Vec<String> {
  std::fs::read_to_string(file).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn allow(file: &Path, path: &str) -> Result<(), String> {
  let mut list = read_list(file);
  if !list.iter().any(|p| p == path) {
    list.push(path.to_string());
    if let Some(dir) = file.parent() {
      std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(file, serde_json::to_string(&list).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
  }
  Ok(())
}

/// The real file behind an allowed path. A link put in its place later leads elsewhere, and is refused.
fn allowed(file: &Path, path: &str) -> Result<PathBuf, String> {
  if !read_list(file).iter().any(|p| p == path) {
    return Err("not-allowed".into());
  }
  let real = std::fs::canonicalize(path).map_err(|_| "missing".to_string())?;
  if real.to_string_lossy() != path {
    return Err("not-allowed".into());
  }
  Ok(real)
}

fn list_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("outside.json"))
}

#[derive(Serialize)]
pub struct Picked {
  name: String,
  path: String,
}

/// Asks the writer for a file and remembers it as one of theirs. None when they close the dialog.
#[tauri::command]
pub async fn outside_pick(app: tauri::AppHandle) -> Result<Option<Picked>, String> {
  let Some(picked) = app.dialog().file().blocking_pick_file() else { return Ok(None) };
  let path = std::fs::canonicalize(picked.into_path().map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
  let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
  let path = path.to_string_lossy().into_owned();
  allow(&list_file(&app)?, &path)?;
  Ok(Some(Picked { name, path }))
}

/// Opens a linked file in its own program ("opened"), or shows it in its folder when it is not a document ("revealed").
/// Fails with "not-allowed" when the writer never picked it on this computer, "missing" when it is no longer there.
#[tauri::command]
pub async fn outside_open(app: tauri::AppHandle, path: String, reveal: bool) -> Result<String, String> {
  let real = allowed(&list_file(&app)?, &path)?;
  let open = !reveal && is_document(&real);
  let status = if cfg!(target_os = "macos") {
    let mut c = Command::new("open");
    if !open {
      c.arg("-R");
    }
    c.arg(&real).status()
  } else if cfg!(windows) {
    // Explorer does not read the \\?\ form that canonicalize gives.
    let plain = path.trim_start_matches(r"\\?\");
    Command::new("explorer").arg(if open { plain.to_string() } else { format!("/select,{plain}") }).status()
  } else {
    Command::new("xdg-open").arg(if open { real.as_path() } else { real.parent().unwrap_or(&real) }).status()
  };
  status.map_err(|e| e.to_string())?;
  Ok(if open { "opened" } else { "revealed" }.into())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn opens_only_what_was_picked() {
    let dir = std::fs::canonicalize(std::env::temp_dir()).unwrap().join(format!("nonpaper-outside-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let list = dir.join("data/outside.json");
    let note = dir.join("note.pdf");
    std::fs::write(&note, "x").unwrap();
    let path = note.to_string_lossy().into_owned();
    assert_eq!(allowed(&list, &path).unwrap_err(), "not-allowed");
    allow(&list, &path).unwrap();
    assert_eq!(allowed(&list, &path).unwrap(), note);
    assert_eq!(allowed(&list, &dir.join("x/../note.pdf").to_string_lossy()).unwrap_err(), "not-allowed");
    #[cfg(unix)]
    {
      // The file is replaced by a link to another one.
      let other = dir.join("other.pdf");
      std::fs::write(&other, "y").unwrap();
      std::fs::remove_file(&note).unwrap();
      std::os::unix::fs::symlink(&other, &note).unwrap();
      assert_eq!(allowed(&list, &path).unwrap_err(), "not-allowed");
    }
    std::fs::remove_file(&note).unwrap();
    assert_eq!(allowed(&list, &path).unwrap_err(), "missing");
    std::fs::remove_dir_all(&dir).ok();
  }

  #[test]
  fn programs_are_not_documents() {
    for name in ["a.app", "a.command", "a.sh", "a.exe", "a.terminal", "a.html", "a.svg", "a", "a.pdf.command"] {
      assert!(!is_document(Path::new(name)), "{name}");
    }
    assert!(is_document(Path::new("Appunti.PDF")));
  }
}
