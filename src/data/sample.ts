// Sample project for the prototype. The texts are project content,
// not interface: that's why they don't go through the i18n catalogs.
import type { Timeline } from "../timeline/types";

export type SceneStatus = "todo" | "draft" | "revision" | "final";
export type NodeKind = "folder" | "scene" | "note" | "character" | "place" | "drawing" | "media" | "map";
export type SectionId = "manuscript" | "research" | "characters" | "places" | "maps" | "drawings";

/** Types that open in the text editor. */
export const textKinds: NodeKind[] = ["scene", "note", "character", "place"];

export interface BinderNode {
  id: string;
  title: string;
  kind: NodeKind;
  status?: SceneStatus;
  synopsis?: string;
  children?: BinderNode[];
  /** For attached files (photos, PDFs): local URL and type. */
  src?: string;
  mime?: string;
  /** For places: position on the map (OpenStreetMap). */
  lat?: number;
  lng?: number;
  /** For scenes: when it happens in the story, "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM". */
  when?: string;
  /** For scenes: the plotlines (timeline rows) it belongs to. */
  plotlines?: string[];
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
                plotlines: ["pt-caterina", "pt-bruno"],
              },
              {
                id: "sc-tabaccheria",
                title: "La tabaccheria",
                kind: "scene",
                status: "draft",
                synopsis: "Caterina riapre il negozio. Arriva un cliente che non fuma.",
                when: "1923-02-14T09:30",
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
                plotlines: ["pt-lanterna"],
              },
              {
                id: "sc-lanterna",
                title: "La Lanterna",
                kind: "scene",
                status: "todo",
                synopsis: "Bruno porta Caterina in cima alla Lanterna. Qualcuno ha tagliato i cavi.",
                when: "1923-02-14T21:00",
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
      { id: "ch-caterina", title: "Caterina Vidali", kind: "character" },
      { id: "ch-bruno", title: "Bruno Sain", kind: "character" },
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
  text: string;
  color: PostitColor;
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

export type ProofKind = "typo" | "accent" | "consistency";

export interface ProofSuggestion {
  id: string;
  sceneId: string;
  kind: ProofKind;
  original: string;
  replacement: string;
  note: Record<"it" | "en", string>;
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
  { id: "ollama", name: "Ollama", local: true },
];

export const defaultAgents = ["perplexity", "claude", "gemini"];

export const sampleQuestion = "Nel 1923 a Trieste il tram lungo le Rive era già elettrico?";

export interface SampleAnswer {
  text: string;
  sources: { title: string; url: string }[];
}

const wikiTram = {
  title: "Rete tranviaria di Trieste",
  url: "https://it.wikipedia.org/wiki/Rete_tranviaria_di_Trieste",
};
const wikiOpicina = {
  title: "Tranvia di Opicina",
  url: "https://it.wikipedia.org/wiki/Tranvia_di_Opicina",
};

export const sampleAnswers: Record<string, SampleAnswer> = {
  perplexity: {
    text: "Sì. A Trieste il tram a cavalli circolava dal 1876 e la rete passò alla trazione elettrica dal 1900. Nel 1923 le linee elettriche servivano il centro e le Rive; dal 1902 era in servizio anche la tranvia di Opicina.",
    sources: [wikiTram, wikiOpicina],
  },
  claude: {
    text: "Sì, è plausibile e documentato: la trazione elettrica arriva nel 1900. Un dettaglio utile per la scena: con la bora forte il servizio veniva spesso ridotto, quindi un tram vuoto con le luci accese all'alba è credibile. Per il percorso esatto lungo le Rive conviene una mappa d'epoca.",
    sources: [wikiTram],
  },
  gemini: {
    text: "Sì. Le prime linee elettriche risalgono al 1900 e negli anni Venti la rete era estesa. Verifica però quale linea passasse proprio sulle Rive nel 1923.",
    sources: [wikiTram],
  },
  gpt: {
    text: "Sì, nel 1923 la rete tranviaria di Trieste era elettrificata da oltre vent'anni.",
    sources: [wikiTram],
  },
  deepseek: {
    text: "Sì. Elettrificazione dal 1900; la tranvia di Opicina dal 1902.",
    sources: [wikiTram, wikiOpicina],
  },
  qwen: {
    text: "Probabilmente sì: le fonti indicano l'elettrificazione all'inizio del Novecento. Controlla una fonte locale per la linea delle Rive.",
    sources: [wikiTram],
  },
  kimi: {
    text: "Sì. Nel 1923 i tram di Trieste erano elettrici; quelli a cavalli erano scomparsi da tempo.",
    sources: [wikiTram],
  },
  ollama: {
    text: "Credo di sì, ma il modello locale non consulta il web: verifica con un agent che cita le fonti.",
    sources: [],
  },
};

export type PersonaId = "editor" | "beta" | "continuity";

export const sampleAdvice: Record<PersonaId, string> = {
  editor:
    "La bora come «inquilino che non paga l'affitto» è un'immagine forte: tienila. Il secondo paragrafo invece spiega troppo: che nessuno uscirà lo capiamo già dal tram vuoto. Domanda: cosa vuole Caterina in questa scena, prima di incontrare Bruno?",
  beta:
    "Mi sono sentito dentro il vento fin dalla prima riga. Mi sono chiesto perché Bruno non la guardi: è arrabbiato con lei o ha paura? Voglio saperlo nella prossima scena.",
  continuity:
    "Nessun conflitto con le schede. Nota: il vaporetto per Muggia parte dal molo vicino, coerente con il luogo. «Katerina» è coerente con la scheda di Caterina (solo Bruno la chiama così).",
};

/** Concept maps: free ideas or binder items, connected by labeled threads. */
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
