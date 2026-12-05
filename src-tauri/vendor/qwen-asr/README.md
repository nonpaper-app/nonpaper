# qwen-asr (vendored)

Pure C inference for Qwen3-ASR by Salvatore Sanfilippo, MIT licence (see LICENSE).

- Source: https://github.com/antirez/qwen-asr
- Commit: 924694251d9e0f18e5d86bbd06aa3ab5f870002d
- Copied files: the engine, the NEON / AVX / generic kernels, audio, tokenizer and safetensors loader. Not copied: main.c (CLI), CUDA / ROCm backends, tests, Python.
- Built by `src-tauri/build.rs` with Apple Accelerate (`-DUSE_BLAS -DACCELERATE_NEW_LAPACK`).

Do not edit these files: update them by copying a newer commit.
