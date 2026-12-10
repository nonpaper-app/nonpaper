# Nonpaper

*Paper, without the paper.* (Italian: *Scrivi su carta. Senza carta.*)

Nonpaper is an open source, local-first writing environment for novelists, screenwriters and creatives.
An heir to Scrivener, designed for people who write "old style" and need to do research.

**The AI does not write for you.** In Nonpaper the AI has only three roles:

- **Researcher**: queries several agents at once (Perplexity, Claude, GPT, Gemini, DeepSeek, Qwen, Kimi, local models with Ollama) and saves the sources in the project.
- **Advisor**: comments and asks questions, but does not rewrite.
- **Proofreader**: proposes corrections that you accept or reject one by one.

> Status: working prototype. See [docs/VISION.md](docs/VISION.md).

Website: [nonpaper-app.github.io/nonpaper](https://nonpaper-app.github.io/nonpaper/), with the web app to try at `/app/`.

## Run it
```
pnpm install
pnpm dev        # web app on http://localhost:5199 (Chrome, Edge, Arc)
pnpm desktop    # desktop app (Tauri; needs Rust)
pnpm site       # builds the website and the web app into dist-site/
```

## Release the desktop app
Push a version tag (`git tag v0.1.0 && git push --tags`): the Desktop workflow builds the app for Mac (Apple Silicon and Intel), Windows and Linux and attaches it to a draft release, which you publish by hand. The builds are not signed yet; the release notes tell people how to open them. Keep the version in `src-tauri/tauri.conf.json` in step with the tag.

## License
[AGPL-3.0](LICENSE). Contributions require the [DCO](CONTRIBUTING.md).
