//! Handing a finished book to other programs on this computer: Calibre, and the folder the writer
//! drags it from (Send to Kindle). The file is written to a temporary folder first; nothing is sent anywhere.

use std::path::PathBuf;
use std::process::Command;

use serde::Serialize;

/// Writes the bytes to `<temp>/Nonpaper/<name>` and returns the path.
fn stage(name: &str, bytes: &[u8]) -> Result<PathBuf, String> {
  let safe: String = name.chars().map(|c| if "/\\:*?\"<>|".contains(c) { '-' } else { c }).collect();
  let dir = std::env::temp_dir().join("Nonpaper");
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let path = dir.join(safe);
  std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
  Ok(path)
}

fn calibredb() -> Option<PathBuf> {
  let candidates = [
    "/Applications/calibre.app/Contents/MacOS/calibredb",
    "C:\\Program Files\\Calibre2\\calibredb.exe",
    "/usr/bin/calibredb",
    "/opt/calibre/calibredb",
  ];
  candidates.iter().map(PathBuf::from).find(|p| p.exists())
}

/// `calibredb add <file>`, in the writer's library or, for tests, in `library`.
fn run_add(db: &PathBuf, path: &PathBuf, library: Option<&std::path::Path>) -> Result<(bool, String), String> {
  let mut cmd = Command::new(db);
  cmd.arg("add").arg(path);
  if let Some(lib) = library {
    cmd.arg("--with-library").arg(lib);
  }
  let out = cmd.output().map_err(|e| e.to_string())?;
  let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
  Ok((out.status.success(), text.trim().to_string()))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalibreResult {
  /// "added": in the library; "opened": handed to the running Calibre window; "missing": Calibre not found.
  outcome: String,
  detail: String,
}

/// Adds the book to the writer's Calibre library with `calibredb add`. While Calibre is open its library
/// is locked: then the file is opened with Calibre itself, which adds it from its own window.
#[tauri::command]
pub fn calibre_add(name: String, bytes: Vec<u8>) -> Result<CalibreResult, String> {
  let path = stage(&name, &bytes)?;
  let Some(db) = calibredb() else {
    return Ok(CalibreResult { outcome: "missing".into(), detail: String::new() });
  };
  let (ok, text) = run_add(&db, &path, None)?;
  if ok {
    return Ok(CalibreResult { outcome: "added".into(), detail: text });
  }
  // Calibre's own window locks the library (its message is translated, so ask the system instead).
  let window_open = cfg!(target_os = "macos") && Command::new("pgrep").args(["-x", "calibre"]).status().map(|s| s.success()).unwrap_or(false);
  if window_open {
    Command::new("open").args(["-a", "calibre"]).arg(&path).status().map_err(|e| e.to_string())?;
    return Ok(CalibreResult { outcome: "opened".into(), detail: String::new() });
  }
  Err(text.trim().chars().take(400).collect())
}

/// Saves the file and shows it selected in Finder (Explorer, the file manager), ready to drag.
#[tauri::command]
pub fn reveal_file(name: String, bytes: Vec<u8>) -> Result<String, String> {
  let path = stage(&name, &bytes)?;
  let status = if cfg!(target_os = "macos") {
    Command::new("open").arg("-R").arg(&path).status()
  } else if cfg!(windows) {
    Command::new("explorer").arg(format!("/select,{}", path.display())).status()
  } else {
    Command::new("xdg-open").arg(path.parent().unwrap_or(&path)).status()
  };
  status.map_err(|e| e.to_string())?;
  Ok(path.display().to_string())
}

/// Opens a PDF in the program this computer reads PDFs with, to print it from there.
#[tauri::command]
pub fn open_pdf(name: String, bytes: Vec<u8>) -> Result<(), String> {
  if !name.to_lowercase().ends_with(".pdf") || !bytes.starts_with(b"%PDF") {
    return Err("not a PDF".into());
  }
  let path = stage(&name, &bytes)?;
  let program = if cfg!(target_os = "macos") {
    "open"
  } else if cfg!(windows) {
    "explorer"
  } else {
    "xdg-open"
  };
  Command::new(program).arg(&path).status().map_err(|e| e.to_string())?;
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;

  /// Uses the real calibredb when it is installed, on a throwaway library: the writer's is never touched.
  #[test]
  fn adds_an_epub_to_a_calibre_library() {
    let Some(db) = calibredb() else { return };
    let lib = std::env::temp_dir().join(format!("nonpaper-calibre-test-{}", std::process::id()));
    std::fs::create_dir_all(&lib).unwrap();
    let epub = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixture.epub");
    let path = stage("Nonpaper test.epub", &std::fs::read(epub).unwrap()).unwrap();
    let (ok, text) = run_add(&db, &path, Some(&lib)).unwrap();
    assert!(ok, "{text}");
    let list = Command::new(&db).args(["list", "--fields", "title", "--with-library"]).arg(&lib).output().unwrap();
    assert!(String::from_utf8_lossy(&list.stdout).contains("Il guardiano del faro"));
    std::fs::remove_dir_all(&lib).ok();
  }
}
