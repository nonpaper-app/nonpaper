# Desktop app and distribution

Code: `src-tauri/`, `src/desktop/`.

## The desktop app
- **Desktop app (Tauri 2)** in `src-tauri/`: `pnpm desktop` runs it, `pnpm tauri build` makes `Nonpaper.app` (30 MB installed, 22 MB zipped). WebKit has no File System Access API, so `src/desktop/tauriFs.ts` gives `format.ts` the same handles backed by real paths (plugin-fs, scope limited to the home folder and external drives); folders are chosen with the system dialog, the last project is remembered by path, exports open a Save dialog.
- **Dictation is on demand**: the system's dictation by default; Qwen3-ASR is never bundled and is downloaded only if the writer picks it in Settings → Dictation (0.6B ≈ 1.9 GB or 1.7B ≈ 4.7 GB, into the app's data folder, removable). It runs inside the app: antirez/qwen-asr (C, MIT) is vendored in `src-tauri/vendor/qwen-asr` and compiled by `build.rs`; audio goes to Rust as raw 16 kHz float32 (`src-tauri/src/dictation.rs`).
  - macOS: Apple Accelerate. Linux: OpenBLAS if present at build time, otherwise the engine's own NEON/AVX kernels.
  - Windows: the engine uses mmap, pthreads and sys/time, so it is not built there yet; Settings say so and offer Win+H. Porting needs a small POSIX shim (MapViewOfFile, winpthreads) or an upstream patch.
  - ChromeOS: the web version works fully in Chrome (File System Access API) with the system's dictation (Search+D); the Linux .deb also runs in the Linux environment, CPU only.

## Distribution without Apple or Microsoft certificates

Nonpaper is non-profit and will not pay for a developer certificate.
- **Signing.** The desktop builds are ad-hoc signed on Mac (`signingIdentity: "-"`), so macOS shows the usual "unidentified developer" step ("Open Anyway"), not "damaged".
- **Releases.** Pushing a `v*` tag builds every system. The release stays a draft while the files upload, then the `publish` job makes it public.
- **Website.** It asks GitHub for the latest release and shows a button for the visitor's system, with the other systems as links. On a Mac the button picks Apple Silicon or Intel where the browser says which, otherwise Apple Silicon. Without a release the box stays hidden.
- **Updates.** Releases are signed with Nonpaper's own update key (Tauri's updater, free, no Apple or Microsoft certificate). At most once a day, `src/desktop/updates.ts` reads `latest.json` from the latest release; when there is a newer version the status bar offers "Update and restart", which saves the project, downloads the update, checks its signature and restarts the app. If that check cannot run (a release without the signature, a `.deb` or `.rpm` install) or installing fails, the notice falls back to "Download", a link to the release page, and "Skip this version". The private key is the repository secret `TAURI_SIGNING_PRIVATE_KEY` (password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`), the public key is in `tauri.conf.json`. Losing the private key means installed apps can no longer update themselves: the owner keeps a copy. Builds up to 0.2.1 have no updater, so their users download 0.2.2 once by hand.
