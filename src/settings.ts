import { agents } from "./data/sample";
import type { LocalTask } from "./ai/ollama";
import type { EpubLayout, PrintLayout } from "./export/layout";

export type TextSize = "s" | "m" | "l";

export interface Settings {
  textSize: TextSize;
  manuscriptLanguage: "it" | "en";
  dailyGoal: number;
  storyYear: number;
  /** Agents enabled in Research. */
  enabledAgents: string[];
  /** API keys: in the prototype they stay in memory; in the desktop version they will go in the system keychain. */
  apiKeys: Record<string, string>;
  ollamaUrl: string;
  dictionary: string;
  /** Which local model does which job. */
  localModels: Partial<Record<LocalTask, string>>;
  dictationEngine: "qwen-local" | "system";
  /** OpenAI-compatible transcription server (on desktop: bundled Qwen3-ASR). */
  dictationUrl: string;
  /** The writer's name, for title pages and headers of exports. */
  author: string;
  /** The book's layout, saved with the project; unset until the writer chooses one. */
  printLayout?: PrintLayout;
  epubLayout?: EpubLayout;
}

export const defaultSettings: Settings = {
  textSize: "m",
  manuscriptLanguage: "it",
  dailyGoal: 1000,
  storyYear: 1923,
  enabledAgents: agents.map((a) => a.id),
  apiKeys: {},
  ollamaUrl: "http://localhost:11434",
  dictionary: "Katerina\nMuggia\nSacchetta",
  localModels: {},
  dictationEngine: "qwen-local",
  dictationUrl: "http://localhost:8000/v1",
  author: "",
};

export const textScale: Record<TextSize, number> = { s: 0.9, m: 1, l: 1.14 };
