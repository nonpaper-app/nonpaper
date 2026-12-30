mod bridge;
mod dictation;
mod fonts;
mod handoff;
mod opened;
mod outside;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_http::init())
    .plugin(tauri_plugin_opener::init())
    .manage(dictation::Dictation::default())
    .manage(opened::Opened::default())
    .invoke_handler(tauri::generate_handler![
      fonts::system_fonts,
      dictation::dictation_available,
      dictation::dictation_models,
      dictation::dictation_download,
      dictation::dictation_cancel,
      dictation::dictation_remove,
      dictation::dictation_transcribe,
      handoff::calibre_add,
      handoff::reveal_file,
      handoff::open_pdf,
      outside::outside_pick,
      outside::outside_open,
      opened::opened_projects,
      bridge::bridge_listen,
    ])
    .setup(|app| {
      // Updates installed in place, checked against the release's signature (desktop only).
      #[cfg(desktop)]
      {
        app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
        app.handle().plugin(tauri_plugin_process::init())?;
      }
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|_app, _event| {
      #[cfg(any(target_os = "macos", target_os = "ios"))]
      if let tauri::RunEvent::Opened { urls } = _event {
        let paths = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| p.to_string_lossy().into_owned()).collect();
        opened::open(_app, paths);
      }
    });
}
