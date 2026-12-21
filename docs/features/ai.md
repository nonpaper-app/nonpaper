# The AI

The five roles are in [VISION](../VISION.md). This file is how they work. Code: `src/ai/`.

## AI: personal keys

Decision (December 2026): **no subscription for now**. AI features use the API keys of the person using Nonpaper (Settings › AI agents) or Ollama locally, for free. A possible subscription will be evaluated later, without removing the option to use one's own keys or Ollama.

**Ask the PDF** finds up to eight relevant excerpts in a Materials PDF with selectable text and sends them to the Ollama model assigned in Settings › Local AI. An answer must cite excerpts supplied to the model. The interface shows the original text of each cited excerpt and its page. Answers go into the AI log as research proposals.

The rules still apply: the AI never writes into the text, and anyone using Ollama locally must be able to do everything for free.

### Which AI for which job, and why (12 December 2026)

| Job | Default | Why |
|---|---|---|
| Proofreader, advisor, continuity, characters, "Your manuscript" | **Local model with Ollama** (Gemma 4 12B) | They read the manuscript. Locally it never leaves the computer, it costs nothing and has no daily limit. |
| Research | **Cloud agents** with the writer's key | Questions about the world ("the port of Trieste in 1923"), not the book. These need web search, which the local model cannot do. |

**Local model.** Gemma 4 12B (Google, **Apache 2.0** since Gemma 4: free and open, commercial use allowed) is about 7.7 GB and runs well on a Mac with 16–18 GB.
- In our tests it found real typos, wrote a sensible critique in good Italian and answered questions about the manuscript correctly.
- It is not a full proofreader: on its first pass it missed «perchè», and it sometimes explains a right correction with the wrong reason.
- Left free on subtle judgements it made false alarms. That is why continuity compares only clear-cut facts with an explicit yes/no verdict, ages are computed in code, and character proposals must be proper names.
- Before sending a book out, a human reread or a large model is still worth it. Every finding is a proposal, so a wrong one costs one click.

**Bigger free models.** antirez's DwarfStar (ds4) runs DeepSeek, GLM and Qwen open-weight models locally, but needs 64–96 GB or more. For writers with that hardware, Research has an **"OpenAI-compatible server"** agent (done 12 December 2026): address, optional key and model, for LM Studio (`http://localhost:1234/v1`), llama.cpp's `llama-server` (port 9931 by default now), vLLM, ds4 or a provider not listed. It has no web search, so its answers are marked as unverified. Ollama works through it too, but its own agent is better: through the OpenAI API Ollama lets Gemma 4 reason at length (four minutes for one question in our test).

**Gemini's free tier.** Google no longer publishes fixed figures; AI Studio shows them per project. Recent unofficial readings give Flash about 5 requests a minute and **20 a day**, and Flash-Lite about 500 a day. Counters reset at midnight Pacific time and apply per project, not per key.
- **Privacy is the real limit.** On the free tier Google may use what is sent to improve its products, and human reviewers may read it. So Gemini free is fine for research and **not for the manuscript**: we never send the manuscript there by default, and Settings › AI agents says so next to Gemini.
- 20 a day is too few for proofreading anyway, because each scene is split into chunks of about 3,500 characters and each chunk is one request.
- **Search grounding is not free.** Tested with a real free-tier key on 12 December 2026: every request with the `google_search` tool got 429 at once, on Flash and on Flash-Lite. The same question without the tool got 200 from Flash. So on the free tier Gemini answers from what it knows, with no sources.
- **The chain** (`askGeminiChain` in `src/ai/research.ts`):
  1. the chosen model with Google Search, which gives sources;
  2. on 429, the same model without search. The answer is marked "no web search: no sources, to be checked", and the prompt asks it to say what needs checking;
  3. on another 429, and only if the **optional fallback** is on (off by default; Settings › AI agents), `gemini-flash-lite-latest` without search, which has a larger daily quota.
- Other errors are never hidden behind the chain. Every error reaches the writer as a plain sentence (quota, key, model, network, server), never as raw JSON; the details go to the console.
- What the test showed: Flash without search answered well (the 1923 tram on the Rive) and, as asked, pointed to what to check in the archives. It still named a source that we could not confirm, which is exactly why these answers are marked as unverified.

### Later: web search for more research agents

 (API facts checked on 12 December 2026). DeepSeek has server-side tools (`deepseek_web_search`, `deepseek_read_url`, citations in `annotations`); Qwen has `enable_search`, but lists no sources in OpenAI-compatible mode; Kimi is retiring its built-in `$web_search` in favour of `/v1/tools/search`.

## The AI at work, and tools without AI (12 December 2026)
- **Proofreader** (local Ollama, structured output): typos, accents, grammar, punctuation and name consistency, read in chunks. A finding is kept only if its text appears verbatim in the scene. **Anachronisms** use the scene's year and places. **Repetitions** (echoes, -mente adverbs, the writer's own tics from Settings) run with no AI. Findings are marks for the session only: they are never saved into the text.
- **Advisor** (local, streaming): four readers (strict editor, beta reader, continuity, dialogue). It never rewrites, answers in at most 150 words and quotes with «». It reads cards, places and timeline only if the writer ticks the box.
- **Researcher**: cloud agents with the writer's own key (Claude with web search, Gemini with Google Search, GPT with web search, Perplexity, DeepSeek, Qwen, Kimi, **GitHub Models**: free with a GitHub account, fine-grained token with "Models: read", no web search so answers are marked unverified; desktop app only, since it sends no CORS headers), plus **Your manuscript**: BM25 over the project's paragraphs, answered by the local model with links that open the passage. Known limit: in the desktop app some providers may be blocked by CORS until requests go through plugin-http.
- **OpenRouter**: BYOK through its OpenAI-compatible chat endpoint. Providers are sorted by price with a per-token rate ceiling, output is limited to 512 tokens, and caching is left to supported models/providers. Answers have no web search and are marked unverified. Model IDs remain editable because the catalog and prices change. Check each model's data terms, especially Contributor tiers that may permit training on prompts.
- **Continuity** (the Book view): the local model notes facts about each person scene by scene. Only clear-cut facts are compared (eyes, hair, job, family) and the model must give a yes/no verdict per group. Ages are computed in code from birth dates and scene dates.
- **Characters from the text**: proper names without a card, proposed with the sentences that mention them; a kept proposal becomes a card made only of the writer's own sentences.
- **AI log** (`ai-log.json`): every proposal, by which model, and what the writer decided. It feeds the **authorship certificate** (PDF with a SHA-256 fingerprint of the manuscript).
- Without AI: **scene versions** with word diff and restore (a safety copy is taken first), **search and replace** across the project (⌘⇧F, text only, titles untouched), **read aloud** (system voices), **book rhythm** (words, words per sentence and dialogue per scene, with a table view), **submissions** tracker, **the drawer** (lock the scenes for 7–42 days) and the **galley proof** (Garamond, justified, hyphenated, read-only).
- **Scene strip**: place picker, moon phase, sunrise and sunset (local solar time), historical weather on click (Open-Meteo archive, from 1940 only) and the age of the characters mentioned.
- New files in `.non`: `versions.json`, `ai-log.json`, `submissions.json`.
