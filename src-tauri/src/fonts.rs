//! The fonts installed on this computer, for the editor's font menu.

/// Family names of every installed font, sorted and without duplicates.
/// Names starting with a dot are system-private faces (macOS) and are left out.
#[tauri::command]
pub async fn system_fonts() -> Vec<String> {
  tauri::async_runtime::spawn_blocking(|| {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut names: Vec<String> = db
      .faces()
      .flat_map(|f| f.families.iter().map(|(name, _)| name.clone()))
      .filter(|n| !n.starts_with('.') && !n.is_empty())
      .collect();
    names.sort_by_key(|n| n.to_lowercase());
    names.dedup();
    names
  })
  .await
  .unwrap_or_default()
}
