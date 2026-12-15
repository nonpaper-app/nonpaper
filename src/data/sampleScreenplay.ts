import { initialDocs, initialSections, type BinderNode, type Section } from "./sample";
import type { ProjectSettings } from "../project/format";
import type { ScriptFormat } from "../screenplay/formats";

/** The same story as a screenplay: shows how Nonpaper handles scripts. Sample content stays in Italian. */
const sp = (el: string, text: string) => `<p data-sp="${el}">${text}</p>`;

export const screenplayDocs: Record<string, string> = {
  "sp-molo":
    sp("heading", "EST. MOLO AUDACE – ALBA") +
    sp("action", "La bora spazza il molo. Le bitte sono incrostate di ghiaccio. CATERINA (30), cappotto da uomo troppo grande, avanza tenendosi alla ringhiera.") +
    sp("action", "In fondo al molo, BRUNO (40) fuma riparandosi con il bavero. Non la guarda arrivare.") +
    sp("character", "CATERINA") +
    sp("dialogue", "Il vaporetto per Muggia?") +
    sp("character", "BRUNO") +
    sp("parenthetical", "senza voltarsi") +
    sp("dialogue", "Oggi no. E neanche domani.") +
    sp("action", "Una raffica. Caterina si aggrappa alla ringhiera. Bruno finalmente la guarda.") +
    sp("character", "BRUNO") +
    sp("dialogue", "Stanotte la Lanterna si è spenta. Undici minuti.") +
    sp("transition", "STACCO SU:"),
  "sp-tabaccheria":
    sp("heading", "INT. TABACCHERIA VIDALI – GIORNO") +
    sp("action", "Le persiane battono. Caterina gira la chiave nella porta: il vento gliela strappa di mano e la sbatte contro il muro.") +
    sp("action", "Sul marciapiede opposto, l'UOMO COL CAPPOTTO GRIGIO non si volta.") +
    sp("character", "UOMO COL CAPPOTTO GRIGIO") +
    sp("parenthetical", "entrando") +
    sp("dialogue", "Un pacchetto di Macedonia.") +
    sp("action", "Paga con le monete contate. Esce. Il pacchetto resta sul banco, intatto."),
  "sp-lanterna":
    sp("heading", "EST. LANTERNA – NOTTE") +
    sp("action", "La luce gira sul mare nero. Poi si ferma. Buio."),
};

export const screenplaySections: Section[] = initialSections.map((s) =>
  s.id === "manuscript"
    ? {
        ...s,
        nodes: [
          {
            id: "act-1",
            title: "Atto primo",
            kind: "folder",
            synopsis: "La bora, la Lanterna spenta, il cliente che non fuma.",
            children: [
              { id: "sp-molo", title: "EST. MOLO AUDACE – ALBA", kind: "scene", status: "draft", synopsis: "Bruno dice a Caterina che la Lanterna si è spenta." },
              { id: "sp-tabaccheria", title: "INT. TABACCHERIA VIDALI – GIORNO", kind: "scene", status: "draft", synopsis: "Il cliente che non fuma." },
              { id: "sp-lanterna", title: "EST. LANTERNA – NOTTE", kind: "scene", status: "todo" },
            ],
          },
        ],
      }
    : s,
);

export const screenplayAllDocs: Record<string, string> = { ...initialDocs, ...screenplayDocs };

/* ---------- The other kinds of script, one short sample each ---------- */

const stageDocs: Record<string, string> = {
  "st-1":
    sp("heading", "SCENA PRIMA") +
    sp("action", "La tabaccheria Vidali, mattina. Fuori la bora. Un banco, una sedia, una persiana che sbatte. CATERINA conta le monete della cassa.") +
    sp("character", "BRUNO") +
    sp("parenthetical", "dalla porta, il cappello in mano") +
    sp("dialogue", "È aperto?") +
    sp("character", "CATERINA") +
    sp("dialogue", "Se è entrato, è aperto.") +
    sp("character", "BRUNO") +
    sp("dialogue", "La Lanterna, stanotte. L'ha vista?") +
    sp("action", "Caterina smette di contare.") +
    sp("character", "CATERINA") +
    sp("parenthetical", "piano") +
    sp("dialogue", "Undici minuti. Li ho contati anch'io."),
  "st-2":
    sp("heading", "SCENA SECONDA") +
    sp("action", "La stessa sera. Il banco è vuoto. Sul banco, un pacchetto di sigarette mai aperto.") +
    sp("character", "CATERINA") +
    sp("dialogue", "Non fuma. L'ho capito da come ha preso il resto.") +
    sp("transition", "BUIO"),
};
const monologueDocs: Record<string, string> = {
  "mn-1":
    sp("dialogue", "Mia madre ha imparato a mandare i messaggi vocali.") +
    sp("parenthetical", "pausa") +
    sp("dialogue", "Il primo durava quattro secondi: \"Pronto?\". Il secondo, undici minuti. Undici minuti in cui mia madre, convinta di aver chiuso, ha fatto il brodo.") +
    sp("dialogue", "Io l'ho ascoltato tutto. Perché al minuto sei ha detto il mio nome.") +
    sp("parenthetical", "prende il telefono, lo guarda") +
    sp("dialogue", "Al gatto. Il gatto si chiama come me. Da prima di me.") +
    sp("dialogue", "Le ho risposto con un vocale. Non l'ha sentito: stava registrando il terzo. Pronto?"),
};
const comicDocs: Record<string, string> = {
  "cx-1":
    sp("heading", "PAGINA 1") +
    sp("panel", "Campo lungo. Il molo di notte, il mare nero, la Lanterna accesa in fondo.") +
    sp("character", "DIDASCALIA") +
    sp("dialogue", "Trieste, febbraio 1923.") +
    sp("panel", "La stessa inquadratura. La Lanterna è spenta.") +
    sp("panel", "Primo piano di CATERINA alla finestra, il vetro appannato dal fiato.") +
    sp("character", "CATERINA") +
    sp("parenthetical", "sussurrando") +
    sp("dialogue", "Uno. Due. Tre..."),
  "cx-2":
    sp("heading", "PAGINA 2") +
    sp("panel", "Vignetta grande, tutta la fascia alta. La persiana della tabaccheria si stacca dal muro.") +
    sp("character", "SFX") +
    sp("dialogue", "SBAM!") +
    sp("panel", "BRUNO sotto la finestra, il cappello schiacciato in testa con la mano, guarda in su.") +
    sp("character", "BRUNO") +
    sp("dialogue", "Quanto è rimasta spenta?") +
    sp("character", "CATERINA") +
    sp("parenthetical", "fuori campo") +
    sp("dialogue", "Undici minuti."),
};

const scene = (id: string, title: string): BinderNode => ({ id, title, kind: "scene", status: "draft" });
const scriptSections = (nodes: BinderNode[]): Section[] => [
  { id: "manuscript", nodes },
  { id: "research", nodes: [] },
  { id: "characters", nodes: [] },
  { id: "places", nodes: [] },
  { id: "maps", nodes: [] },
  { id: "drawings", nodes: [] },
];

/** Samples by format; the film one is `screenplaySections`, with its storyboards. */
export const scriptSamples: Partial<Record<ScriptFormat, { title: string; settings: Partial<ProjectSettings>; sections: Section[]; docs: Record<string, string> }>> = {
  stage: {
    title: "Undici minuti",
    settings: { scriptFormat: "stage" },
    sections: scriptSections([{ id: "st-act", title: "Atto unico", kind: "folder", children: [scene("st-1", "SCENA PRIMA"), scene("st-2", "SCENA SECONDA")] }]),
    docs: stageDocs,
  },
  monologue: {
    title: "Pronto",
    settings: { scriptFormat: "monologue", scriptTone: "comic" },
    sections: scriptSections([scene("mn-1", "Pronto")]),
    docs: monologueDocs,
  },
  comic: {
    title: "La Lanterna",
    settings: { scriptFormat: "comic" },
    sections: scriptSections([scene("cx-1", "PAGINA 1"), scene("cx-2", "PAGINA 2")]),
    docs: comicDocs,
  },
};
