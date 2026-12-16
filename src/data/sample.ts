// Sample project for the prototype. The texts are project content,
// not interface: that's why they don't go through the i18n catalogs.
import type { Timeline } from "../timeline/types";

/** A status of the project (settings.statuses): "todo", "draft", "revision", "final" to start with, or one the writer added. */
export type SceneStatus = string;
/** Pages around the story: the first four come before it, the last two after, wherever they sit in the manuscript. */
export type Matter = "copyright" | "dedication" | "epigraph" | "preface" | "acknowledgements" | "about";
export const matters: Matter[] = ["copyright", "dedication", "epigraph", "preface", "acknowledgements", "about"];
export type NodeKind = "folder" | "scene" | "note" | "character" | "place" | "drawing" | "media" | "map";
export type SectionId = "manuscript" | "research" | "characters" | "places" | "maps" | "drawings" | "trash";

/** Types that open in the text editor. */
export const textKinds: NodeKind[] = ["scene", "note", "character", "place"];

export interface BinderNode {
  id: string;
  title: string;
  kind: NodeKind;
  status?: SceneStatus;
  synopsis?: string;
  children?: BinderNode[];
  /** For attached files (photos, PDFs, videos): local URL and type. */
  src?: string;
  mime?: string;
  /** For a video on the web (YouTube, Vimeo, Google Drive...): its link; such a media node has no file. */
  url?: string;
  /** For a file that stays where it is, outside the project: its name and, on the desktop, its path on the computer that linked it. */
  outside?: { name: string; path?: string };
  /** For a picture made by an image model: the model, so it is always shown as AI-generated. */
  aiBy?: string;
  /** For places: position on the map (OpenStreetMap). */
  lat?: number;
  lng?: number;
  /** For scenes: when it happens in the story, "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM". */
  when?: string;
  /** For scenes: the plotlines (timeline rows) it belongs to. */
  plotlines?: string[];
  /** For scenes: where it happens (a place in Places), for its sky and weather. */
  placeId?: string;
  /** For characters: date of birth, "YYYY" or "YYYY-MM-DD", to show their age in every scene. */
  born?: string;
  /** A label of the project's (settings.labels), shown as a colour on cards and in the outline. */
  label?: string;
  /** Keywords of the project's (settings.keywords), by id. */
  keywords?: string[];
  /** False when the item stays out of the exported book (Scrivener's "Include in Compile"). */
  compile?: boolean;
  /** For scenes: a page before or after the story (dedication, copyright...), not a scene of it. */
  matter?: Matter;
  /** What it is in the book, when the writer chose (project/sections.ts): "part", "chapter", "scene" or a type of their own. */
  sectionType?: string;
  /** Bookmarked: listed in the bookmarks of the project. */
  bookmarked?: boolean;
  /** Other documents of the project this one is written with: ids, in order. */
  related?: string[];
  /** The writer's own fields (settings.fields), by field id: text, "YYYY-MM-DD" or "yes". */
  fields?: Record<string, string>;
  /** An icon of the writer's choice in the binder (see components/nodeIcons.ts). */
  icon?: string;
  /** Where the card lies on the free board, in pixels. */
  pos?: { x: number; y: number };
  /** Words to reach in this item. */
  target?: number;
  /** In the trash: the section and the folder it came from, where it goes back when restored. */
  trashedFrom?: SectionId;
  trashedIn?: string;
}

export interface Section {
  id: SectionId;
  nodes: BinderNode[];
}

export const projectTitle = "Il guardiano del faro";
/** Year the story is set in: used by the historical maps. */
export const projectYear = 1923;

export const initialSections: Section[] = [
  {
    id: "manuscript",
    nodes: [
      {
        id: "part-1",
        title: "Parte prima: La bora",
        kind: "folder",
        synopsis: "Tre giorni di bora. La Lanterna si spegne e qualcuno in città lo sapeva prima.",
        children: [
          {
            id: "ch-1",
            title: "Capitolo 1",
            kind: "folder",
            synopsis: "Il mattino della bora: Caterina, Bruno, il cliente che non fuma.",
            children: [
              {
                id: "sc-molo",
                title: "Il molo",
                kind: "scene",
                status: "revision",
                synopsis:
                  "Trieste, febbraio 1923. La bora ferma la città; al molo Audace Bruno dice a Caterina che la Lanterna si è spenta.",
                when: "1923-02-14T06:10",
                placeId: "pl-molo",
                plotlines: ["pt-caterina", "pt-bruno"],
              },
              {
                id: "sc-tabaccheria",
                title: "La tabaccheria",
                kind: "scene",
                status: "draft",
                synopsis: "Caterina riapre il negozio. Arriva un cliente che non fuma.",
                when: "1923-02-14T09:30",
                placeId: "pl-tabaccheria",
                plotlines: ["pt-caterina", "pt-lanterna"],
              },
            ],
          },
          {
            id: "ch-2",
            title: "Capitolo 2",
            kind: "folder",
            synopsis: "La notte nella Lanterna.",
            children: [
              {
                id: "sc-notte",
                title: "La notte prima",
                kind: "scene",
                status: "todo",
                synopsis: "Un uomo sale le scale della Lanterna con una tenaglia in tasca. Fuori la bora comincia.",
                when: "1923-02-13T23:40",
                placeId: "pl-lanterna",
                plotlines: ["pt-lanterna"],
              },
              {
                id: "sc-lanterna",
                title: "La Lanterna",
                kind: "scene",
                status: "todo",
                synopsis: "Bruno porta Caterina in cima alla Lanterna. Qualcuno ha tagliato i cavi.",
                when: "1923-02-14T21:00",
                placeId: "pl-lanterna",
                plotlines: ["pt-caterina", "pt-bruno", "pt-lanterna"],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "research",
    nodes: [{ id: "rs-bora", title: "La bora: raffiche e stagioni", kind: "note" }],
  },
  {
    id: "characters",
    nodes: [
      { id: "ch-caterina", title: "Caterina Vidali", kind: "character", born: "1895-09-02" },
      { id: "ch-bruno", title: "Bruno Sain", kind: "character", born: "1868-11-20" },
    ],
  },
  {
    id: "places",
    nodes: [
      { id: "pl-molo", title: "Molo Audace", kind: "place", lat: 45.6523, lng: 13.7661 },
      { id: "pl-lanterna", title: "La Lanterna", kind: "place", lat: 45.6492, lng: 13.756 },
      { id: "pl-tabaccheria", title: "La tabaccheria", kind: "place", lat: 45.649, lng: 13.7703 },
      { id: "pl-casa-bruno", title: "Casa di Bruno", kind: "place" },
    ],
  },
  {
    id: "maps",
    nodes: [{ id: "cm-relazioni", title: "Chi conosce chi", kind: "map" }],
  },
  {
    id: "drawings",
    nodes: [
      { id: "dr-tabaccheria", title: "Pianta della tabaccheria", kind: "drawing" },
      { id: "dr-rive", title: "Mappa delle Rive", kind: "drawing" },
    ],
  },
];

export type PostitColor = "yellow" | "blue" | "pink";

export interface Postit {
  id: string;
  /** What the note says; for a voice note, its caption or transcript. */
  text: string;
  color: PostitColor;
  /** A voice note: the recording (a data: URL in memory, a path in media/voice/ on disk) and its length. */
  audio?: string;
  seconds?: number;
  /** A video note: a link on the web, or "media:<id>" for a video file in Materials. */
  video?: string;
}

/** The sample timeline: three plotlines and one "what if" from the tobacconist's. */
export const sampleTimeline: Timeline = {
  plotlines: [
    { id: "pt-caterina", name: "Caterina", color: "red" },
    { id: "pt-bruno", name: "Bruno", color: "blue" },
    { id: "pt-lanterna", name: "Il mistero della Lanterna", color: "amber" },
  ],
  whatIfs: [
    {
      id: "wi-cliente",
      question: "E se il cliente fosse lui a tagliare i cavi?",
      from: "sc-tabaccheria",
      cards: [
        { id: "wc-1", title: "Il cliente torna", synopsis: "A fine giornata il cliente che non fuma torna e chiede di Bruno." },
        { id: "wc-2", title: "La tenaglia", synopsis: "Caterina trova una tenaglia dimenticata sul bancone, ancora sporca di catrame." },
      ],
    },
  ],
};

export const initialPostits: Record<string, Postit[]> = {
  "ch-1": [
    { id: "pi-1", text: "E se il cliente che non fuma fosse lui a tagliare i cavi?", color: "yellow" },
    { id: "pi-2", text: "Bruno non deve mai dire perché è arrabbiato. Mai.", color: "pink" },
  ],
  "part-1": [{ id: "pi-3", text: "Ritmo: ogni capitolo finisce con il vento che cambia.", color: "blue" }],
};

export const initialNotes: Record<string, string> = {
  "sc-molo":
    "Verificare: il vaporetto per Muggia partiva dal molo Audace o dal molo della Pescheria?\nLa frase dei cappelli forse è troppo carina.",
  "ch-caterina": "Ha studiato a Vienna un anno, poi è tornata quando il padre si è ammalato.",
};

/**
 * Sample drawing: the floor plan of the tobacco shop, in "skeleton" format
 * that Excalidraw turns into hand-drawn elements.
 */
export const sampleDrawings: Record<string, unknown[]> = {
  "dr-tabaccheria": [
    { type: "rectangle", x: 0, y: 0, width: 560, height: 360, strokeColor: "#1f2622" },
    { type: "line", x: 380, y: 0, points: [[0, 0], [0, 360]], strokeColor: "#1f2622" },
    { type: "rectangle", x: 60, y: 210, width: 240, height: 50, backgroundColor: "#e6e9e5", fillStyle: "solid", label: { text: "Bancone" } },
    { type: "rectangle", x: 40, y: 30, width: 300, height: 40, label: { text: "Scaffale: tabacchi e francobolli" } },
    { type: "rectangle", x: 410, y: 40, width: 120, height: 120, label: { text: "Scala per la stanza di sopra" } },
    { type: "text", x: 410, y: 300, text: "Retrobottega" },
    { type: "line", x: 140, y: 360, points: [[0, 0], [80, 0]], strokeColor: "#fcfcfa", strokeWidth: 4 },
    { type: "arrow", x: 180, y: 440, points: [[0, 0], [0, -70]], strokeColor: "#2e4c9e", label: { text: "Ingresso da via del Teatro Romano" } },
    { type: "text", x: 600, y: 200, text: "La saracinesca si alza a metà:\nda qui Caterina vede le scarpe\nprima delle facce.", strokeColor: "#2e4c9e" },
  ],
};

// The proofreader's marks are already in the text as span[data-proof-id]:
// the editor reads them as annotations, not as edits.
export const initialDocs: Record<string, string> = {
  "sc-molo": `
<p>La bora arrivò prima dell'alba, come <span data-proof-id="p1">un'altro</span> inquilino che non paga l'affitto. Caterina la sentì battere contro le persiane della stanza sopra la tabaccheria e capì che il vaporetto per Muggia, quel giorno, non sarebbe partito.</p>
<p>Scese in strada con il cappotto del padre, quello con le tasche sfondate, e si tenne ai muri fino alle Rive. Il tram passò sferragliando, vuoto, con le luci ancora accese. Si chiese <span data-proof-id="p2">qual'è</span> il senso di aprire il negozio in una giornata così, <span data-proof-id="p3">perchè</span> a Trieste nessuno esce di casa quando il vento porta via le persone insieme ai cappelli.</p>
<p>Al molo Audace trovò Bruno, il guardiano, che fumava al riparo di un carro. Non la guardò.</p>
<p>«<span data-proof-id="p4">Katerina</span>» disse soltanto. «La Lanterna si è spenta stanotte.»</p>
<p>Lei pensò alle navi passate al buio, e a chi le aspettava in porto.</p>`,
  "sc-tabaccheria": `
<p>Alle nove Caterina alzò la saracinesca a metà, quanto bastava per far capire che era aperto senza invitare la bora a entrare.</p>
<p>Il primo cliente fu un uomo con il cappello in mano e le scarpe asciutte. Chiese un francobollo per Vienna, e non comprò sigarette.</p>`,
  "sc-notte": "",
  "sc-lanterna": "",
  "rs-bora": `
<p>Vento catabatico da est-nord-est. Raffiche oltre i 150 km/h sul golfo; più frequente da novembre a marzo.</p>
<p>Sulle Rive si tendevano corde tra i lampioni per aggrapparsi. Da verificare: erano già in uso negli anni Venti?</p>`,
  "ch-caterina": `
<p>Caterina Vidali, 27 anni. Gestisce la tabaccheria del padre in via del Teatro Romano. Parla italiano, sloveno e il tedesco dei clienti viennesi.</p>
<p>Bruno è l'unico che la chiama Katerina, alla slovena.</p>`,
  "ch-bruno": `
<p>Bruno Sain, 54 anni, guardiano della Lanterna da prima della guerra. Fuma tabacco che non compra da Caterina.</p>`,
  "pl-molo": `
<p>Ex molo San Carlo, ribattezzato molo Audace nel 1922 in ricordo del cacciatorpediniere arrivato nel 1918.</p>`,
  "pl-tabaccheria": `
<p>Via del Teatro Romano. Una vetrina, una saracinesca che si alza a metà, la stanza di Caterina al primo piano.</p>`,
  "pl-casa-bruno": `
<p>Da decidere: San Giacomo o Città Vecchia? Deve vedere il mare dalla finestra.</p>`,
  "pl-lanterna": `
<p>Il vecchio faro del porto, del 1833, alla radice del molo Fratelli Bandiera. Il nuovo Faro della Vittoria non esiste ancora (1927).</p>`,
};

export type ProofKind =
  | "typo"
  | "accent"
  | "grammar"
  | "punctuation"
  | "consistency"
  | "anachronism"
  | "echo"
  | "adverb"
  | "tic"
  | "spelling" | "house";

/**
 * Something marked in the text in Revision mode. With a replacement it is a correction to accept or not;
 * without one (anachronisms, repetitions) it is only a note to look at.
 */
export interface ProofSuggestion {
  id: string;
  sceneId: string;
  kind: ProofKind;
  /** The marked words, exactly as in the text. */
  original: string;
  replacement?: string;
  /** A few words around `original`, to find the right occurrence. */
  context?: string;
  /** Where the mark goes when the finding was computed on the text itself (repetitions). */
  at?: number;
  note: string | Record<"it" | "en", string>;
  /** For anachronisms: when the thing came into use. */
  since?: number;
  /** The model that proposed it; "nonpaper" for checks that run without AI. */
  by?: string;
  /** Its entry in the AI log. */
  logId?: string;
}

export const initialProofs: ProofSuggestion[] = [
  {
    id: "p1",
    sceneId: "sc-molo",
    kind: "typo",
    original: "un'altro",
    replacement: "un altro",
    note: {
      it: "Davanti a un nome maschile «un» non vuole l'apostrofo.",
      en: "Before a masculine noun, Italian «un» takes no apostrophe.",
    },
  },
  {
    id: "p2",
    sceneId: "sc-molo",
    kind: "typo",
    original: "qual'è",
    replacement: "qual è",
    note: {
      it: "«Qual è» è un troncamento: si scrive senza apostrofo.",
      en: "«Qual è» is a truncation and takes no apostrophe.",
    },
  },
  {
    id: "p3",
    sceneId: "sc-molo",
    kind: "accent",
    original: "perchè",
    replacement: "perché",
    note: {
      it: "«Perché» vuole l'accento acuto.",
      en: "«Perché» takes an acute accent.",
    },
  },
  {
    id: "p4",
    sceneId: "sc-molo",
    kind: "consistency",
    original: "Katerina",
    replacement: "Caterina",
    note: {
      it: "Altrove il nome è Caterina. Nella scheda del personaggio però Bruno la chiama Katerina: se è voluto, lascia com'è.",
      en: "Elsewhere the name is Caterina. Her character sheet says Bruno calls her Katerina: if that's intended, let it be.",
    },
  },
];

export interface Agent {
  id: string;
  name: string;
  local?: boolean;
}

export const agents: Agent[] = [
  { id: "perplexity", name: "Perplexity" },
  { id: "claude", name: "Claude" },
  { id: "gemini", name: "Gemini" },
  { id: "gpt", name: "GPT" },
  { id: "deepseek", name: "DeepSeek" },
  { id: "qwen", name: "Qwen" },
  { id: "kimi", name: "Kimi" },
  { id: "github", name: "GitHub Models" },
  { id: "openrouter", name: "OpenRouter" },
  { id: "ollama", name: "Ollama", local: true },
  // Any server with the OpenAI chat API (LM Studio, llama.cpp, vLLM…): the name comes from the interface strings.
  { id: "custom", name: "" },
  // Answers from the book itself, by citing its passages: the name comes from the interface strings.
  { id: "manuscript", name: "", local: true },
];

export const defaultAgents = ["manuscript", "perplexity", "claude", "gemini"];

export const sampleQuestion = "Nel 1923 a Trieste il tram lungo le Rive era già elettrico?";

export interface ConceptNode {
  id: string;
  x: number;
  y: number;
  /** Free idea. */
  label?: string;
  /** Or a binder item (character, place, scene). */
  ref?: string;
}

export interface ConceptEdge {
  id: string;
  from: string;
  to: string;
  label: string;
}

export interface ConceptMap {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export const initialConceptMaps: Record<string, ConceptMap> = {
  "cm-relazioni": {
    nodes: [
      { id: "n-caterina", ref: "ch-caterina", x: 0, y: 40 },
      { id: "n-bruno", ref: "ch-bruno", x: 460, y: 40 },
      { id: "n-cliente", label: "Il cliente che non fuma", x: 40, y: 300 },
      { id: "n-lanterna", ref: "pl-lanterna", x: 640, y: 300 },
      { id: "n-cavi", label: "Chi ha tagliato i cavi?", x: 340, y: 500 },
    ],
    edges: [
      { id: "e-1", from: "n-bruno", to: "n-caterina", label: "la chiama Katerina" },
      { id: "e-2", from: "n-cliente", to: "n-caterina", label: "compra solo francobolli" },
      { id: "e-3", from: "n-bruno", to: "n-lanterna", label: "la custodisce" },
      { id: "e-4", from: "n-cliente", to: "n-cavi", label: "sospetto" },
      { id: "e-5", from: "n-lanterna", to: "n-cavi", label: "spenta stanotte" },
    ],
  },
};
