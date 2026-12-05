//! Dictation with Qwen3-ASR, on the writer's request only.
//!
//! The model is never bundled: it is downloaded from Hugging Face into the app's data folder
//! when the writer chooses it in Settings → Dictation, and can be removed from there.
//! Transcription runs antirez/qwen-asr (C, Apple Accelerate), linked into the app by build.rs.

use std::ffi::{c_char, c_float, c_int, c_void, CStr, CString};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::AsyncWriteExt;

/* ---------- The C engine ---------- */

/// Whether this build can run Qwen3-ASR (not on Windows yet, see build.rs).
pub const AVAILABLE: bool = cfg!(not(windows));

#[repr(C)]
struct QwenCtx {
  _private: [u8; 0],
}

#[cfg(not(windows))]
unsafe extern "C" {
  fn qwen_load(model_dir: *const c_char) -> *mut QwenCtx;
  fn qwen_free(ctx: *mut QwenCtx);
  fn qwen_set_force_language(ctx: *mut QwenCtx, language: *const c_char) -> c_int;
  fn qwen_transcribe_audio(ctx: *mut QwenCtx, samples: *const c_float, n_samples: c_int) -> *mut c_char;
  fn qwen_set_threads(n: c_int);
  fn qwen_get_num_cpus() -> c_int;
  fn free(p: *mut c_void);
}

/// A loaded model. The C context is only touched while holding the mutex.
struct Loaded {
  model: String,
  ctx: *mut QwenCtx,
}
unsafe impl Send for Loaded {}

impl Drop for Loaded {
  fn drop(&mut self) {
    #[cfg(not(windows))]
    unsafe {
      qwen_free(self.ctx)
    };
  }
}

#[derive(Default)]
pub struct Dictation {
  loaded: Arc<Mutex<Option<Loaded>>>,
  cancel: Mutex<Option<Arc<AtomicBool>>>,
}

/* ---------- The two models ---------- */

struct Model {
  id: &'static str,
  repo: &'static str,
  files: &'static [&'static str],
}

const MODELS: &[Model] = &[
  Model {
    id: "qwen3-asr-0.6b",
    repo: "Qwen/Qwen3-ASR-0.6B",
    files: &["config.json", "generation_config.json", "vocab.json", "merges.txt", "model.safetensors"],
  },
  Model {
    id: "qwen3-asr-1.7b",
    repo: "Qwen/Qwen3-ASR-1.7B",
    files: &[
      "config.json",
      "generation_config.json",
      "vocab.json",
      "merges.txt",
      "model.safetensors.index.json",
      "model-00001-of-00002.safetensors",
      "model-00002-of-00002.safetensors",
    ],
  },
];

fn model(id: &str) -> Result<&'static Model, String> {
  MODELS.iter().find(|m| m.id == id).ok_or_else(|| format!("unknown model {id}"))
}

fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
  Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("models"))
}

/// A model counts as installed only after every file arrived: the marker is written last.
const DONE: &str = ".complete";

#[derive(Serialize)]
pub struct ModelState {
  id: String,
  installed: bool,
  bytes: u64,
}

#[tauri::command]
pub fn dictation_available() -> bool {
  AVAILABLE
}

#[tauri::command]
pub fn dictation_models(app: AppHandle) -> Result<Vec<ModelState>, String> {
  let dir = models_dir(&app)?;
  Ok(
    MODELS
      .iter()
      .map(|m| {
        let d = dir.join(m.id);
        let bytes = std::fs::read_dir(&d)
          .map(|it| it.filter_map(|e| e.ok()?.metadata().ok()).map(|md| md.len()).sum())
          .unwrap_or(0);
        ModelState { id: m.id.into(), installed: d.join(DONE).exists(), bytes }
      })
      .collect(),
  )
}

#[derive(Clone, Serialize)]
struct Progress {
  id: String,
  done: u64,
  total: u64,
}

#[tauri::command]
pub async fn dictation_download(app: AppHandle, state: State<'_, Dictation>, id: String) -> Result<(), String> {
  let m = model(&id)?;
  let dir = models_dir(&app)?.join(m.id);
  tokio::fs::create_dir_all(&dir).await.map_err(|e| e.to_string())?;
  let cancel = Arc::new(AtomicBool::new(false));
  *state.cancel.lock().unwrap() = Some(cancel.clone());

  let client = reqwest::Client::builder().user_agent("Nonpaper").build().map_err(|e| e.to_string())?;
  let url = |f: &str| format!("https://huggingface.co/{}/resolve/main/{f}", m.repo);

  // Sizes first, so the bar shows the whole download and not file by file.
  let mut sizes = Vec::new();
  for f in m.files {
    let r = client.head(url(f)).send().await.map_err(|e| e.to_string())?;
    sizes.push(r.content_length().unwrap_or(0));
  }
  let total: u64 = sizes.iter().sum();
  let mut done = 0u64;

  for (f, size) in m.files.iter().zip(sizes) {
    let target = dir.join(f);
    if target.exists() && std::fs::metadata(&target).map(|md| md.len()).unwrap_or(0) == size {
      done += size;
      continue;
    }
    let part = dir.join(format!("{f}.part"));
    let r = client.get(url(f)).send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
    let mut out = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
    let mut stream = r.bytes_stream();
    let mut last = 0u64;
    while let Some(chunk) = stream.next().await {
      if cancel.load(Ordering::Relaxed) {
        drop(out);
        let _ = tokio::fs::remove_file(&part).await;
        return Err("cancelled".into());
      }
      let chunk = chunk.map_err(|e| e.to_string())?;
      out.write_all(&chunk).await.map_err(|e| e.to_string())?;
      done += chunk.len() as u64;
      if done - last > 4 << 20 {
        last = done;
        let _ = app.emit("dictation-progress", Progress { id: id.clone(), done, total });
      }
    }
    out.flush().await.map_err(|e| e.to_string())?;
    tokio::fs::rename(&part, &target).await.map_err(|e| e.to_string())?;
  }
  tokio::fs::write(dir.join(DONE), b"").await.map_err(|e| e.to_string())?;
  let _ = app.emit("dictation-progress", Progress { id, done: total, total });
  Ok(())
}

#[tauri::command]
pub fn dictation_cancel(state: State<'_, Dictation>) {
  if let Some(c) = state.cancel.lock().unwrap().as_ref() {
    c.store(true, Ordering::Relaxed);
  }
}

#[tauri::command]
pub fn dictation_remove(app: AppHandle, state: State<'_, Dictation>, id: String) -> Result<(), String> {
  let m = model(&id)?;
  let mut loaded = state.loaded.lock().unwrap();
  if loaded.as_ref().is_some_and(|l| l.model == id) {
    *loaded = None;
  }
  let dir = models_dir(&app)?.join(m.id);
  if dir.exists() {
    std::fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
  }
  Ok(())
}

/// Audio arrives as raw bytes: mono float32, 16 kHz, little endian.
/// Headers: `x-model` (model id) and `x-language` (e.g. "Italian").
#[tauri::command]
pub async fn dictation_transcribe(app: AppHandle, state: State<'_, Dictation>, request: tauri::ipc::Request<'_>) -> Result<String, String> {
  let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
    return Err("expected raw audio".into());
  };
  let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
  let id = header("x-model");
  let language = header("x-language");
  let samples: Vec<f32> = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
  let dir = models_dir(&app)?.join(model(&id)?.id);
  if !dir.join(DONE).exists() {
    return Err("model not installed".into());
  }
  let loaded = state.loaded.clone();
  run(loaded, dir, id, language, samples).await
}

#[cfg(windows)]
async fn run(_: Arc<Mutex<Option<Loaded>>>, _: PathBuf, _: String, _: String, _: Vec<f32>) -> Result<String, String> {
  Err("Qwen3-ASR is not available on Windows yet".into())
}

#[cfg(not(windows))]
async fn run(loaded: Arc<Mutex<Option<Loaded>>>, dir: PathBuf, id: String, language: String, samples: Vec<f32>) -> Result<String, String> {
  tauri::async_runtime::spawn_blocking(move || {
    let mut slot = loaded.lock().unwrap();
    if slot.as_ref().map(|l| l.model != id).unwrap_or(true) {
      *slot = None;
      unsafe { qwen_set_threads(qwen_get_num_cpus()) };
      let path = CString::new(dir.to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
      let ctx = unsafe { qwen_load(path.as_ptr()) };
      if ctx.is_null() {
        return Err("could not load the model".to_string());
      }
      *slot = Some(Loaded { model: id, ctx });
    }
    let l = slot.as_ref().unwrap();
    let lang = CString::new(language).unwrap_or_default();
    unsafe { qwen_set_force_language(l.ctx, lang.as_ptr()) };
    let out = unsafe { qwen_transcribe_audio(l.ctx, samples.as_ptr(), samples.len() as c_int) };
    if out.is_null() {
      return Err("transcription failed".to_string());
    }
    let text = unsafe { CStr::from_ptr(out) }.to_string_lossy().trim().to_string();
    unsafe { free(out as *mut c_void) };
    Ok(text)
  })
  .await
  .map_err(|e| e.to_string())?
}
