import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { DoorClosed, DoorOpen, FileText, LayoutGrid, MapPin, Network, PanelLeft, PanelRight, Settings2 } from "lucide-react";
import { Binder } from "./components/Binder";
import { ResearchPanel } from "./components/ResearchPanel";
import { AdvisorPanel } from "./components/AdvisorPanel";
import { ProofPanel, type ProofState } from "./components/ProofPanel";
import { Board } from "./components/Board";
import { NotesPanel } from "./components/NotesPanel";
import { MediaView } from "./components/MediaView";
import { PdfView, type PdfHighlight } from "./components/PdfView";
import { ImportDialog } from "./components/ImportDialog";
import type { ManuscriptImport } from "./pdf/manuscript";
import { PlaceMap } from "./components/PlaceMap";
import { Atlas } from "./components/Atlas";
import { ConceptMapView } from "./components/ConceptMapView";
import { ProofMark, acceptProof, findProofRange, keepOriginal, revealProof } from "./editor/proofMark";
import { applyTheme, loadTheme, type Theme } from "./theme";
import { Logo } from "./components/Logo";
import { DictationButton } from "./components/DictationButton";
import { SettingsDialog } from "./components/SettingsDialog";
import { defaultSettings, textScale, type Settings } from "./settings";
import {
  initialConceptMaps,
  initialDocs,
  initialNotes,
  initialPostits,
  initialProofs,
  initialSections,
  projectTitle,
  sampleDrawings,
  textKinds,
  type BinderNode,
  type ConceptMap,
  type Postit,
  type ProofSuggestion,
  type SampleAnswer,
  type Section,
} from "./data/sample";

// Excalidraw is heavy: it loads only when you open a drawing.
const DrawingView = lazy(() => import("./components/DrawingView"));

type Mode = "writing" | "revision";
type Tab = "notes" | "research" | "advisor" | "proof";


function countWords(text: string) {
  return text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
}

function htmlToText(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function flatten(nodes: BinderNode[]): BinderNode[] {
  return nodes.flatMap((n) => [n, ...(n.children ? flatten(n.children) : [])]);
}

function reorderIn(nodes: BinderNode[], folderId: string, from: number, to: number): BinderNode[] {
  return nodes.map((n) => {
    if (n.id === folderId && n.children) {
      const children = [...n.children];
      const [moved] = children.splice(from, 1);
      children.splice(to, 0, moved);
      return { ...n, children };
    }
    return n.children ? { ...n, children: reorderIn(n.children, folderId, from, to) } : n;
  });
}

const isText = (n?: BinderNode) => !!n && textKinds.includes(n.kind);

const ATLAS = "atlas:places";

function updateNode(nodes: BinderNode[], id: string, patch: Partial<BinderNode>): BinderNode[] {
  return nodes.map((n) =>
    n.id === id ? { ...n, ...patch } : n.children ? { ...n, children: updateNode(n.children, id, patch) } : n,
  );
}

export default function App() {
  const { t, i18n } = useTranslation();
  const [sections, setSections] = useState<Section[]>(initialSections);
  const [selectedId, setSelectedId] = useState("sc-molo");
  const [mode, setMode] = useState<Mode>("revision");
  const [tab, setTab] = useState<Tab>("proof");
  const [binderOpen, setBinderOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string | undefined>(undefined);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const changeSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  // ⌘, (or Ctrl+,) opens settings, as in Mac apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--book-scale", String(textScale[settings.textSize]));
  }, [settings.textSize]);
  const [postits, setPostits] = useState<Record<string, Postit[]>>(initialPostits);
  const [notes, setNotes] = useState<Record<string, string>>(initialNotes);
  const drawings = useRef<Record<string, readonly unknown[]>>({});
  const conceptMaps = useRef<Record<string, ConceptMap>>({ ...initialConceptMaps });
  const lastMap = useRef("cm-relazioni");
  const [proofStates, setProofStates] = useState<Record<string, ProofState>>(() =>
    Object.fromEntries(initialProofs.map((p) => [p.id, "open"])),
  );
  const [activeProof, setActiveProof] = useState<string | null>(null);

  const docs = useRef<Record<string, string>>({ ...initialDocs });
  // The text document loaded in the editor (it can stay loaded while you look at a board or a drawing).
  const docIdRef = useRef(selectedId);
  const [wordCounts, setWordCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.entries(initialDocs).map(([id, html]) => [id, countWords(htmlToText(html))])),
  );

  const allNodes = useMemo(() => sections.flatMap((s) => flatten(s.nodes)), [sections]);
  const manuscriptIds = useMemo(
    () => flatten(sections.find((s) => s.id === "manuscript")!.nodes).filter((n) => n.kind === "scene").map((n) => n.id),
    [sections],
  );
  const initialManuscriptWords = useRef(
    manuscriptIds.reduce((sum, id) => sum + countWords(htmlToText(initialDocs[id] ?? "")), 0),
  );

  const editor = useEditor({
    extensions: [StarterKit, ProofMark],
    content: docs.current[selectedId],
    editorProps: {
      attributes: { spellcheck: "false", "aria-label": projectTitle },
      handleClick: (_view, _pos, event) => {
        const el = (event.target as HTMLElement).closest("[data-proof-id]");
        const id = el?.getAttribute("data-proof-id");
        if (id && document.body.dataset.mode === "revision") {
          setActiveProof(id);
          setTab("proof");
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      const id = docIdRef.current;
      docs.current[id] = editor.getHTML();
      setWordCounts((w) => ({ ...w, [id]: countWords(editor.getText()) }));
      // If the author rewrites the marked spot, the correction lapses on its own.
      setProofStates((states) => {
        let changed = false;
        const next = { ...states };
        for (const p of initialProofs) {
          if (p.sceneId === id && next[p.id] === "open" && !findProofRange(editor, p.id)) {
            next[p.id] = "gone";
            changed = true;
          }
        }
        return changed ? next : states;
      });
    },
  });

  useEffect(() => {
    document.body.dataset.mode = mode;
  }, [mode]);

  const select = useCallback(
    (id: string) => {
      if (!editor) return;
      setSelectedId(id);
      setActiveProof(null);
      const target = allNodes.find((n) => n.id === id);
      if (!isText(target) || id === docIdRef.current) return;
      docs.current[docIdRef.current] = editor.getHTML();
      docIdRef.current = id;
      editor.commands.setContent(docs.current[id] ?? "", { emitUpdate: false });
      // Let the page mount before focusing it.
      requestAnimationFrame(() => editor.commands.focus("start"));
    },
    [editor, allNodes],
  );

  const addMedia = (files: FileList) => {
    const added: BinderNode[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || f.type === "application/pdf")
      .map((f, i) => ({
        id: `md-${Date.now()}-${i}`,
        kind: "media",
        title: f.name.replace(/\.[^.]+$/, ""),
        src: URL.createObjectURL(f),
        mime: f.type,
      }));
    if (!added.length) return;
    setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, ...added] } : s)));
    setSelectedId(added[0].id);
  };

  // PDF highlights: each one also becomes a research note with its page.
  const [highlights, setHighlights] = useState<Record<string, PdfHighlight[]>>({});
  const addHighlight = (pdfNode: BinderNode, h: Omit<PdfHighlight, "id">) => {
    const id = `hl-${Date.now()}`;
    setHighlights((all) => ({ ...all, [pdfNode.id]: [...(all[pdfNode.id] ?? []), { ...h, id }] }));
    const short = h.text.length > 38 ? `${h.text.slice(0, 36)}…` : h.text;
    const noteId = `rs-${id}`;
    docs.current[noteId] =
      `<blockquote><p>${escapeHtml(h.text)}</p></blockquote>` +
      `<p>${escapeHtml(t("pdf.citation", { title: pdfNode.title, page: h.page }))}</p>`;
    setWordCounts((w) => ({ ...w, [noteId]: countWords(h.text) }));
    setSections((secs) =>
      secs.map((s) => {
        if (s.id !== "research") return s;
        // The note goes right after its PDF.
        const i = s.nodes.findIndex((n) => n.id === pdfNode.id);
        const nodes = [...s.nodes];
        nodes.splice(i + 1 + (highlights[pdfNode.id]?.length ?? 0), 0, {
          id: noteId,
          kind: "note",
          title: `«${short}», p. ${h.page}`,
        });
        return { ...s, nodes };
      }),
    );
  };

  // Importing a manuscript from PDF.
  const [importFile, setImportFile] = useState<File | null>(null);
  const doImport = (r: ManuscriptImport, title: string, file: File, attach: boolean) => {
    const stamp = Date.now();
    const counts: Record<string, number> = {};
    let imported = 0;
    const chapters: BinderNode[] = r.chapters.map((c, ci) => ({
      id: `im-${stamp}-${ci}`,
      kind: "folder",
      title: c.title,
      children: c.scenes.map((sc, si) => {
        const id = `im-${stamp}-${ci}-${si}`;
        docs.current[id] = sc.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
        counts[id] = sc.words;
        imported += sc.words;
        return { id, kind: "scene", title: sc.title, status: "draft", synopsis: "" } as BinderNode;
      }),
    }));
    const partId = `im-${stamp}`;
    // Imported words don't count as written today.
    initialManuscriptWords.current += imported;
    setWordCounts((w) => ({ ...w, ...counts }));
    setSections((secs) =>
      secs.map((s) => {
        if (s.id === "manuscript") return { ...s, nodes: [...s.nodes, { id: partId, kind: "folder", title, children: chapters }] };
        if (s.id === "research" && attach)
          return {
            ...s,
            nodes: [...s.nodes, { id: `md-${stamp}`, kind: "media", title, src: URL.createObjectURL(file), mime: file.type }],
          };
        return s;
      }),
    );
    setImportFile(null);
    setSelectedId(partId);
  };

  const addMap = () => {
    const id = `cm-${Date.now()}`;
    conceptMaps.current[id] = { nodes: [], edges: [] };
    setSections((secs) =>
      secs.map((s) => (s.id === "maps" ? { ...s, nodes: [...s.nodes, { id, kind: "map", title: t("binder.newMap") }] } : s)),
    );
    setSelectedId(id);
  };

  const addDrawing = () => {
    const id = `dr-${Date.now()}`;
    setSections((secs) =>
      secs.map((s) =>
        s.id === "drawings" ? { ...s, nodes: [...s.nodes, { id, kind: "drawing", title: t("binder.newDrawing") }] } : s,
      ),
    );
    setSelectedId(id);
  };

  const sceneProofs = initialProofs.filter((p) => p.sceneId === docIdRef.current);
  const node = allNodes.find((n) => n.id === selectedId);
  const docNode = allNodes.find((n) => n.id === docIdRef.current);
  const places = flatten(sections.find((s) => s.id === "places")!.nodes).filter((n) => n.kind === "place");
  const movePlace = (id: string, lat: number, lng: number) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, { lat, lng }) })));
  const view: "text" | "board" | "drawing" | "media" | "atlas" | "map" = selectedId === ATLAS
    ? "atlas"
    : !node || isText(node)
    ? "text"
    : node.kind === "folder"
      ? "board"
      : node.kind === "drawing"
        ? "drawing"
        : node.kind === "map"
          ? "map"
          : "media";
  if (view === "map") lastMap.current = selectedId;

  // Characters, places and scenes: what can be put on a concept map.
  const linkable = allNodes.filter((n) => n.kind === "character" || n.kind === "place" || n.kind === "scene");

  // Top switcher: Page / Board / Maps / Places.
  const parentFolder = (id: string): string | undefined => {
    const walk = (nodes: BinderNode[], parent?: string): string | undefined => {
      for (const n of nodes) {
        if (n.id === id) return parent;
        const found = n.children && walk(n.children, n.kind === "folder" ? n.id : parent);
        if (found) return found;
      }
    };
    return walk(sections.find((s) => s.id === "manuscript")!.nodes);
  };
  const firstFolder = sections.find((s) => s.id === "manuscript")!.nodes.find((n) => n.kind === "folder")?.id;
  const views = [
    { id: "page", icon: FileText, active: view === "text", go: () => select(docIdRef.current) },
    {
      id: "board",
      icon: LayoutGrid,
      active: view === "board",
      go: () => {
        const target = parentFolder(docIdRef.current) ?? firstFolder;
        if (target) setSelectedId(target);
      },
    },
    { id: "maps", icon: Network, active: view === "map", go: () => setSelectedId(lastMap.current) },
    { id: "places", icon: MapPin, active: view === "atlas", go: () => setSelectedId(ATLAS) },
  ] as const;
  const folderWords = (n?: BinderNode): number =>
    !n ? 0 : n.kind === "folder" ? (n.children ?? []).reduce((s, c) => s + folderWords(c), 0) : (wordCounts[n.id] ?? 0);
  const tabs: Tab[] = mode === "revision" ? ["notes", "research", "advisor", "proof"] : ["notes"];
  const activeTab: Tab = tabs.includes(tab) ? tab : "notes";

  const handleAccept = (p: ProofSuggestion) => {
    if (!editor) return;
    acceptProof(editor, p.id, p.replacement);
    setProofStates((s) => ({ ...s, [p.id]: "accepted" }));
    setActiveProof(null);
  };

  const handleKeep = (p: ProofSuggestion) => {
    if (!editor) return;
    keepOriginal(editor, p.id);
    setProofStates((s) => ({ ...s, [p.id]: "kept" }));
    setActiveProof(null);
  };

  const handleFocusProof = (id: string) => {
    setActiveProof(id);
    if (editor) revealProof(editor, id);
  };

  const getSelection = () => {
    if (!editor) return "";
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, " ").trim();
  };

  const saveResearch = (agentName: string, question: string, answer: SampleAnswer) => {
    const id = `rs-${Date.now()}`;
    const short = question.length > 42 ? `${question.slice(0, 40)}…` : question;
    const sources = answer.sources
      .map((s) => `<a href="${escapeHtml(s.url)}">${escapeHtml(s.title)}</a>`)
      .join(", ");
    const date = new Date().toLocaleDateString(i18n.language);
    docs.current[id] =
      `<p><strong>${escapeHtml(question)}</strong></p><p>${escapeHtml(answer.text)}</p>` +
      (sources ? `<p>${escapeHtml(t("research.sources"))}: ${sources}</p>` : "") +
      `<p>${escapeHtml(agentName)}, ${escapeHtml(date)}</p>`;
    setWordCounts((w) => ({ ...w, [id]: countWords(answer.text) }));
    setSections((secs) =>
      secs.map((s) =>
        s.id === "research"
          ? {
              ...s,
              nodes: [...s.nodes, { id, kind: "note", title: t("research.savedNoteTitle", { agent: agentName, question: short }) }],
            }
          : s,
      ),
    );
  };

  const manuscriptWords = manuscriptIds.reduce((sum, id) => sum + (wordCounts[id] ?? 0), 0);
  const written = Math.max(0, manuscriptWords - initialManuscriptWords.current);
  const openProofs = sceneProofs.filter((p) => proofStates[p.id] === "open").length;
  const nf = new Intl.NumberFormat(i18n.language);

  const showPanel = panelOpen && view !== "drawing" && view !== "map";
  const columns = [binderOpen ? "264px" : null, "minmax(0,1fr)", showPanel ? (mode === "revision" ? "380px" : "300px") : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`grid h-dvh grid-rows-[48px_minmax(0,1fr)_32px] overflow-hidden mode-${mode}`}>
      <style>{`.mode-revision .proof[data-proof-id="${activeProof ?? ""}"]{background:var(--color-red-wash)}`}</style>

      {/* Top bar */}
      <header className="flex items-center gap-3 border-b border-rule px-3">
        <button
          type="button"
          onClick={() => setBinderOpen(!binderOpen)}
          aria-pressed={binderOpen}
          title={t("app.toggleBinder")}
          aria-label={t("app.toggleBinder")}
          className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
        >
          <PanelLeft size={17} />
        </button>
        <Logo className="text-[21px]" />
        <span className="h-4 w-px bg-rule" aria-hidden />
        <span className="truncate text-[13.5px] text-graphite">{projectTitle}</span>

        <nav aria-label={t("views.label")} className="ml-auto flex rounded-lg bg-desk-deep p-0.5">
          {views.map(({ id, icon: Icon, active, go }) => (
            <button
              key={id}
              type="button"
              onClick={go}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
                active ? "bg-paper font-medium shadow-[0_1px_2px_rgba(31,38,34,0.12)]" : "text-graphite hover:text-ink"
              }`}
            >
              <Icon size={14} aria-hidden />
              {t(`views.${id}`)}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <div
            role="radiogroup"
            aria-label={t("mode.label")}
            title={t("mode.hint")}
            className="flex rounded-lg bg-desk-deep p-0.5"
          >
            {(["writing", "revision"] as const).map((m) => {
              const Icon = m === "writing" ? DoorClosed : DoorOpen;
              const on = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMode(m)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
                    on ? "bg-paper font-medium shadow-[0_1px_2px_rgba(31,38,34,0.12)]" : "text-graphite hover:text-ink"
                  }`}
                >
                  <Icon size={14} aria-hidden />
                  {t(`mode.${m}`)}
                  {m === "revision" && openProofs > 0 && !on && (
                    <span className="size-1.5 rounded-full bg-pencil-red" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(!panelOpen)}
            aria-pressed={panelOpen}
            title={t("app.togglePanel")}
            aria-label={t("app.togglePanel")}
            className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <PanelRight size={17} />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-haspopup="dialog"
            title={`${t("settings.open")} (⌘,)`}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <Settings2 size={15} aria-hidden />
            {t("settings.open")}
          </button>
        </div>
      </header>

      {/* Body: binder, main view, side panel */}
      <div className="grid min-h-0 overflow-hidden" style={{ gridTemplateColumns: columns, gridTemplateRows: "minmax(0,1fr)" }}>
        {binderOpen && (
          <aside className="min-h-0 overflow-hidden border-r border-rule">
            <Binder
              sections={sections}
              selectedId={selectedId}
              wordCounts={wordCounts}
              onSelect={select}
              onAddMedia={addMedia}
              onImport={setImportFile}
              onAddDrawing={addDrawing}
              onOpenAtlas={() => setSelectedId(ATLAS)}
              atlasOpen={selectedId === ATLAS}
              onAddMap={addMap}
            />
          </aside>
        )}

        <main
          className={`desk-surface min-h-0 ${view === "drawing" || view === "atlas" || view === "map" || (view === "media" && node?.mime === "application/pdf") ? "overflow-hidden" : "overflow-y-auto px-6 py-10"}`}
        >
          {/* The page stays mounted even when you look at something else: the editor keeps its state. */}
          <article
            hidden={view !== "text"}
            className="manuscript sheet relative mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.5rem,6vw,5rem)] pt-14 pb-24"
          >
            <header className="sheet-title mb-8">
              <h1 className="font-display text-[30px] leading-tight font-medium" >
                {docNode?.title}
              </h1>
              {docNode?.synopsis && (
                <p className="mt-2 font-book text-[15px] text-graphite italic">
                  <span className="sr-only">{t("editor.synopsis")}: </span>
                  {docNode.synopsis}
                </p>
              )}
              {docNode?.status && (
                <p className="mt-3 text-[12.5px] text-graphite">{t(`status.${docNode.status}`)}</p>
              )}
            </header>
            {/* Mounted only when the page is visible: Leaflet can't measure a hidden container. */}
            {view === "text" && docNode?.kind === "place" && (
              <PlaceMap
                key={docNode.id}
                place={docNode}
                places={places}
                year={settings.storyYear}
                onMove={movePlace}
                onOpen={select}
              />
            )}
            {(wordCounts[docIdRef.current] ?? 0) === 0 && (
              <p className="pointer-events-none absolute font-book text-[19px] text-graphite/70 italic">
                {t("editor.emptyScene")}
              </p>
            )}
            <EditorContent editor={editor} />
          </article>
          {view === "text" && (
            <DictationButton
              engine={settings.dictationEngine}
              url={settings.dictationUrl}
              language={settings.manuscriptLanguage}
              onText={(text) => editor?.chain().focus().insertContent(text + " ").run()}
              onOpenSettings={() => {
                setSettingsSection("dictation");
                setSettingsOpen(true);
              }}
            />
          )}

          {view === "board" && node && (
            <Board
              folder={node}
              wordCounts={wordCounts}
              postits={postits[node.id] ?? []}
              onOpen={select}
              onReorder={(folderId, from, to) =>
                setSections((secs) => secs.map((s) => ({ ...s, nodes: reorderIn(s.nodes, folderId, from, to) })))
              }
              onPostitsChange={(folderId, list) => setPostits((p) => ({ ...p, [folderId]: list }))}
            />
          )}

          {view === "drawing" && node && (
            <Suspense fallback={<p className="p-6 text-graphite">{t("drawing.loading")}</p>}>
              <DrawingView
                key={`${node.id}-${theme}`}
                id={node.id}
                title={node.title}
                saved={drawings.current[node.id]}
                skeleton={sampleDrawings[node.id]}
                onChange={(id, els) => {
                  drawings.current[id] = els;
                }}
              />
            </Suspense>
          )}

          {view === "media" && node && node.mime === "application/pdf" && (
            <PdfView
              key={node.id}
              node={node}
              highlights={highlights[node.id] ?? []}
              onHighlight={(h) => addHighlight(node, h)}
            />
          )}
          {view === "media" && node && node.mime !== "application/pdf" && <MediaView node={node} />}

          {view === "atlas" && <Atlas places={places} onOpen={select} />}

          {view === "map" && node && (
            <ConceptMapView
              key={`${node.id}-${theme}`}
              id={node.id}
              title={node.title}
              map={conceptMaps.current[node.id] ?? { nodes: [], edges: [] }}
              linkable={linkable}
              onChange={(id, map) => {
                conceptMaps.current[id] = map;
              }}
              onOpen={select}
            />
          )}
        </main>

        {showPanel && (
          <aside aria-label={t("panel.label")} className="flex min-h-0 flex-col border-l border-rule bg-chrome">
            <div role="tablist" className="flex border-b border-rule px-2">
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setTab(id)}
                  className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13.5px] ${
                    activeTab === id
                      ? id === "proof"
                        ? "border-pencil-red font-medium"
                        : id === "notes"
                          ? "border-ink font-medium"
                          : "border-pencil-blue font-medium"
                      : "border-transparent text-graphite hover:text-ink"
                  }`}
                >
                  {t(`panel.${id}`)}
                  {id === "proof" && openProofs > 0 && (
                    <span className="rounded-full bg-pencil-red px-1.5 text-[11px] font-semibold text-paper tabular-nums">
                      {openProofs}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="min-h-0 flex-1">
              {activeTab === "notes" && node && (
                <NotesPanel
                  key={node.id}
                  title={node.title}
                  value={notes[node.id] ?? ""}
                  onChange={(v) => setNotes((n) => ({ ...n, [node.id]: v }))}
                />
              )}
              {activeTab === "research" && <ResearchPanel getSelection={getSelection} onSave={saveResearch} enabledAgents={settings.enabledAgents} />}
              {activeTab === "advisor" && <AdvisorPanel />}
              {activeTab === "proof" && (
                <ProofPanel
                  proofs={sceneProofs}
                  states={proofStates}
                  activeId={activeProof}
                  onFocus={(id) => {
                    if (view !== "text") setSelectedId(docIdRef.current);
                    handleFocusProof(id);
                  }}
                  onAccept={handleAccept}
                  onKeep={handleKeep}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <ImportDialog file={importFile} onClose={() => setImportFile(null)} onImport={doImport} />

      <SettingsDialog
        open={settingsOpen}
        startSection={settingsSection}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsSection(undefined);
        }}
        theme={theme}
        onTheme={(th) => {
          applyTheme(th);
          setTheme(th);
        }}
        settings={settings}
        onChange={changeSettings}
      />

      {/* Status bar */}
      <footer className="flex items-center gap-5 border-t border-rule px-4 text-[12.5px] text-graphite tabular-nums">
        {view === "text" && docNode?.kind === "scene" && (
          <span>{t("footer.scene", { count: wordCounts[docIdRef.current] ?? 0 })}</span>
        )}
        {view === "text" && docNode?.kind !== "scene" && (
          <span>{t("binder.words", { count: wordCounts[docIdRef.current] ?? 0 })}</span>
        )}
        {view === "board" && <span>{t("footer.folder", { count: folderWords(node) })}</span>}
        <span>{t("footer.manuscript", { count: nf.format(manuscriptWords) })}</span>
        <span className="flex items-center gap-2">
          {t("footer.goal", { done: nf.format(written), goal: nf.format(settings.dailyGoal) })}
          <span className="h-1 w-20 overflow-hidden rounded-full bg-desk-deep" aria-hidden>
            <span className="block h-full bg-ink" style={{ width: `${Math.min(100, (written / Math.max(1, settings.dailyGoal)) * 100)}%` }} />
          </span>
        </span>
        <span className="ml-auto">{t("app.prototypeNotice")}</span>
      </footer>
    </div>
  );
}
