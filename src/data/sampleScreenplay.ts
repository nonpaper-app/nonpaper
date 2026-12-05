import { initialDocs, initialSections, type Section } from "./sample";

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
