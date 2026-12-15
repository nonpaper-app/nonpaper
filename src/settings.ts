import type { OwnScript } from "./screenplay/own";
import type { HouseStyle } from "./text/houseStyle";
import { agents } from "./data/sample";
import type { DayWords, Goals } from "./project/goals";
import type { LocalTask } from "./ai/ollama";
import type { EpubLayout, PrintLayout } from "./export/layout";
import type { TypeStyle } from "./editor/styles";
import type { ArtProvider } from "./ai/coverArt";
import type { CoverDesign } from "./cover/design";
import type { PublishInfo } from "./publish/package";
import type { Production } from "./screenplay/production";
import type { ScriptFormat, ScriptTone } from "./screenplay/formats";
import type { CitedWork } from "./project/format";
import type { MapArea } from "./maps/area";
import { zoteroDefault, type ZoteroSettings } from "./integrations/zotero";
import { postingDefault, type PostingSettings } from "./integrations/posting";

export type TextSize = "s" | "m" | "l";

export interface Settings {
  textSize: TextSize;
  /** The project's typographic styles (see editor/styles.ts); none saved means the defaults. */
  styles?: TypeStyle[];
  /** The project's own statuses; none saved means the four every project starts with. */
  statuses?: { id: string; name: string; color: string }[];
  /** Targets for the manuscript, and the words of each day (see project/goals.ts). */
  goals?: Goals;
  /** The house style of the publication the text is for (see text/houseStyle.ts). */
  house?: HouseStyle;
  history?: DayWords[];
  /** The outline's columns, saved with the project. */
  outline?: string[];
  /** The writer's own fields for the items (see project/lists.tsx). */
  fields?: { id: string; name: string; type: "text" | "date" | "check" }[];
  /** Labels and keywords for binder items, saved in the project. */
  labels?: { id: string; name: string; color: string }[];
  keywords?: { id: string; name: string; color: string }[];
  manuscriptLanguage: "it" | "en";
  dailyGoal: number;
  storyYear: number;
  /** Agents enabled in Research. */
  enabledAgents: string[];
  /** API keys: in the prototype they stay in memory; in the desktop version they will go in the system keychain. */
  apiKeys: Record<string, string>;
  /** The model each research agent uses, when the writer changes the default. */
  agentModels: Record<string, string>;
  /** When Gemini's daily quota runs out, retry on Flash-Lite. Optional, off by default. */
  geminiFallback: boolean;
  ollamaUrl: string;
  /** Base URL of the "OpenAI-compatible server" research agent. */
  customAgentUrl: string;
  /** How other devices sharing a project folder call this one ("Mac di Anna"). Empty: a default name. */
  deviceName?: string;
  dictionary: string;
  /** The writer's pet words and phrases, one per line: the repetition check points them out. */
  tics: string;
  /** Whether the advisor may read character sheets, places and timeline besides the scene. */
  advisorReadsProject: boolean;
  /** The manuscript is in the drawer until this date: saved with the project. */
  drawer?: { since: string; until: string };
  /** Which local model does which job. */
  localModels: Partial<Record<LocalTask, string>>;
  dictationEngine: "qwen-local" | "system";
  /** Which Qwen3-ASR model the desktop app uses, once downloaded. */
  dictationModel: "qwen3-asr-0.6b" | "qwen3-asr-1.7b";
  /** OpenAI-compatible transcription server (on desktop: bundled Qwen3-ASR). */
  dictationUrl: string;
  /** The writer's name, for title pages and headers of exports. */
  author: string;
  /** The book's layout, saved with the project; unset until the writer chooses one. */
  printLayout?: PrintLayout;
  epubLayout?: EpubLayout;
  /** The cover, saved with the project. */
  cover?: CoverDesign;
  /** Store details (description, keywords, ISBN), saved with the project. */
  publish?: PublishInfo;
  production?: Production;
  /** What kind of script the project is (absent: film), saved with it. */
  scriptFormat?: ScriptFormat;
  scriptTone?: ScriptTone;
  /** The writer's own script formats, and the one in use; scriptFormat is then the one it starts from (see screenplay/own.ts). */
  ownScripts?: OwnScript[];
  ownScript?: string;
  references?: Record<string, CitedWork>;
  mapArea?: MapArea;
  /** Which image model makes cover pictures; OpenAI and Gemini use the research keys, FLUX its own ("bfl"). */
  /** Where references come from: the Zotero app on this computer, or zotero.org (key in apiKeys.zotero). */
  zotero: ZoteroSettings;
  /** Blog and social accounts for sharing excerpts; their passwords and tokens are in apiKeys. */
  posting: PostingSettings;
  coverArt: { provider: ArtProvider; models: Partial<Record<ArtProvider, string>>; localUrl: string };
}

export const defaultSettings: Settings = {
  textSize: "m",
  manuscriptLanguage: "it",
  dailyGoal: 1000,
  storyYear: 1923,
  // The custom server is off until the writer sets it up.
  enabledAgents: agents.filter((a) => a.id !== "custom").map((a) => a.id),
  apiKeys: {},
  agentModels: {},
  geminiFallback: false,
  ollamaUrl: "http://localhost:11434",
  customAgentUrl: "http://localhost:1234/v1",
  dictionary: "Katerina\nMuggia\nSacchetta",
  tics: "",
  advisorReadsProject: false,
  localModels: {},
  dictationEngine: "system",
  dictationModel: "qwen3-asr-0.6b",
  dictationUrl: "http://localhost:8000/v1",
  author: "",
  coverArt: { provider: "local", models: {}, localUrl: "http://127.0.0.1:7860" },
  zotero: zoteroDefault,
  posting: postingDefault,
};

export const textScale: Record<TextSize, number> = { s: 0.9, m: 1, l: 1.14 };
