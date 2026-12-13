//! Projects opened from the Finder: a double-click on a `.non` package, or one dropped on the Dock icon.
//! macOS can send them before the page has loaded, so they wait here until the page asks.

use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Default)]
pub struct Opened(Mutex<Vec<String>>);

/// The projects the system asked to open and the page has not taken yet.
#[tauri::command]
pub fn opened_projects(state: tauri::State<Opened>) -> Vec<String> {
  std::mem::take(&mut *state.0.lock().unwrap())
}

#[allow(dead_code)] // only macOS (and iOS) send open-file events
pub fn open(app: &AppHandle, paths: Vec<String>) {
  if paths.is_empty() {
    return;
  }
  app.state::<Opened>().0.lock().unwrap().extend(paths);
  // A page that is already running hears about it at once.
  let _ = app.emit("project-opened", ());
}
