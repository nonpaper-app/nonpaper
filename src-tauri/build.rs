fn main() {
  // Windows lacks mmap, pthreads and sys/time, which the engine uses: there dictation is the system's (Win+H) for now.
  if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
    build_qwen_asr();
  }
  tauri_build::build()
}

fn build_qwen_asr() {
  // Qwen3-ASR in pure C (antirez/qwen-asr, MIT), linked into the app: dictation needs no Python and no server.
  let dir = "vendor/qwen-asr";
  let files = [
    "qwen_asr.c",
    "qwen_asr_kernels.c",
    "qwen_asr_kernels_generic.c",
    "qwen_asr_kernels_neon.c",
    "qwen_asr_kernels_avx.c",
    "qwen_asr_audio.c",
    "qwen_asr_encoder.c",
    "qwen_asr_decoder.c",
    "qwen_asr_tokenizer.c",
    "qwen_asr_safetensors.c",
  ];
  let mut build = cc::Build::new();
  build
    .files(files.iter().map(|f| format!("{dir}/{f}")))
    .include(dir)
    .opt_level(3)
    .flag_if_supported("-ffast-math")
    .warnings(false);
  match std::env::var("CARGO_CFG_TARGET_OS").as_deref() {
    // Apple Accelerate: always there on the Mac.
    Ok("macos") => {
      build.define("USE_BLAS", None).define("ACCELERATE_NEW_LAPACK", None);
      println!("cargo:rustc-link-lib=framework=Accelerate");
    }
    // Linux: OpenBLAS when the build machine has it (the .deb then depends on libopenblas0),
    // otherwise the engine's own NEON/AVX kernels, slower but with no dependency.
    Ok("linux") if std::path::Path::new("/usr/include/openblas/cblas.h").exists() => {
      build.define("USE_BLAS", None).define("USE_OPENBLAS", None).include("/usr/include/openblas");
      println!("cargo:rustc-link-lib=openblas");
    }
    _ => {}
  }
  build.compile("qwen_asr");
  println!("cargo:rustc-link-lib=pthread");
  println!("cargo:rerun-if-changed={dir}");
}
