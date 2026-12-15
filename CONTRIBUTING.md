# Contributing to Nonpaper

Thanks for contributing!

## Developer Certificate of Origin (DCO)
Every commit must be signed off: by signing off you certify that you have the right to submit the code
under the terms of the [DCO 1.1](https://developercertificate.org/).

```
git commit -s -m "feat: ..."
```

## Contributions made with AI tools
Allowed, under three rules:

- **You are the author.** An AI is not a co-author: do not add `Co-Authored-By` trailers for an AI tool. Your DCO sign-off certifies the whole commit, whatever helped you write it, so read and understand every line before you sign.
- **Say so.** Add an `Assisted-by:` trailer naming the tool, after your sign-off:

  ```
  feat(export): mirrored margins in DOCX

  Signed-off-by: Ada Lovelace <ada@example.org>
  Assisted-by: Codex
  ```

  With more than one tool, add one line for each. Nonpaper itself is developed with the help of two, `Assisted-by: Claude Code` and `Assisted-by: Codex`.

- **Same bar as any other code.** It must build, pass the type check and follow `AGENTS.md`.

For Claude Code, `.claude/settings.json` in this repository already writes the `Assisted-by` trailer instead of a co-author. Codex and other agents find the same rule in `AGENTS.md`.

## Non-negotiable principle
The AI in Nonpaper **never writes into the author's text**: it only produces research, comments and suggestions that the author accepts or rejects.
PRs that add text generation ("continue", "rewrite", "expand") will not be accepted.

## Translations
Italian and English are maintained by the core team; other languages come from the community via Weblate (link coming soon).
