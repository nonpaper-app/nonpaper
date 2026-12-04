import { agents } from "./data/sample";
import type { LocalTask } from "./ai/ollama";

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
};

export const textScale: Record<TextSize, number> = { s: 0.9, m: 1, l: 1.14 };
