import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { asHandle, isDesktop } from "./desktop/tauriFs";
import { canMove, insertNode, lastFolder, moveNode, pathTo, removeNode, type Place } from "./data/tree";
import { openUrl } from "./publish/handoff";
import { checkForUpdate, skipUpdate, type Update } from "./desktop/updates";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Archive, BookOpen, Clapperboard, DoorClosed, DoorOpen, FileText, GanttChart, LayoutGrid, MapPin, Network, PanelLeft, PanelRight, Search, Settings2 } from "lucide-react";
import { Binder, type NewKind } from "./components/Binder";
import { ResearchPanel } from "./components/ResearchPanel";
import { AdvisorPanel } from "./components/AdvisorPanel";
import { ProofPanel, type CheckKind, type ChecksState, type ProofState } from "./components/ProofPanel";
import { VersionsPanel } from "./components/VersionsPanel";
import { SearchDialog } from "./components/SearchDialog";
import { ReadAloud } from "./components/ReadAloud";
import { BornField, SceneStrip } from "./components/SceneStrip";
import { BookView, type BookScene, type BookTab } from "./components/BookView";
import { GalleyView, type GalleyItem } from "./components/GalleyView";
import { findAnachronisms, proofread } from "./ai/proof";
import { localModelFor } from "./ai/local";
import { aiEvent, settle, type AiEvent } from "./ai/log";
import { askAgent, type ResearchAnswer } from "./ai/research";
import { askManuscript } from "./ai/ask";
import { dialogueOf, type AdvisorContext } from "./ai/advisor";
import type { CharacterProposal } from "./ai/characters";
import { findRepetitions } from "./text/repetitions";
import { passagesOf } from "./text/retrieve";
import { certificatePdf } from "./export/certificate";
import { download } from "./export/source";
import { Board } from "./components/Board";
import { NotesPanel } from "./components/NotesPanel";
import { MediaView } from "./components/MediaView";
import { PdfView, type PdfHighlight } from "./components/PdfView";
import { ImportDialog } from "./components/ImportDialog";
import type { ManuscriptImport } from "./pdf/manuscript";
import { PlaceMap } from "./components/PlaceMap";
import { Atlas } from "./components/Atlas";
import { ConceptMapView } from "./components/ConceptMapView";
import { TimelineView } from "./components/TimelineView";
import { emptyTimeline, type Timeline, type WhatIf } from "./timeline/types";
import { ProofMark, acceptProof, clearFindings, findProofRange, keepOriginal, locate, markFindings, revealProof, textIndex } from "./editor/proofMark";
import { applyTheme, loadNight, loadTheme, saveNight, saveTheme, themeNow, type NightSchedule, type Theme } from "./theme";
import { Logo } from "./components/Logo";
import { DictationButton } from "./components/DictationButton";
import { SettingsDialog } from "./components/SettingsDialog";
import { defaultSettings, textScale, type Settings } from "./settings";
import { ProjectMenu, type SaveStatus } from "./components/ProjectMenu";
import { Screenplay, type RevisionColour } from "./screenplay/elements";
import { activeRevision } from "./screenplay/production";
import { Citation, Footnote } from "./editor/notes";
import { NotesFoot, focusNoteOf } from "./components/NotesFoot";
import { findMisspellings, namesToIgnore, spellerFor } from "./text/spelling";
import { defaultDeviceName, deviceId } from "./project/device";
import { estimatePages } from "./screenplay/fountain";
import { ScreenplayBar } from "./components/ScreenplayBar";
import { screenplayAllDocs, screenplaySections } from "./data/sampleScreenplay";
import { sampleStoryboards } from "./data/sampleStoryboard";
import { StoryboardView } from "./components/StoryboardView";
import { ExportDialog } from "./components/ExportDialog";
import { chaptersOf, citedIn, type ExportSource } from "./export/source";
import { epubDefault, presets } from "./export/layout";
import { coverDefault } from "./cover/design";
import { isbnValid } from "./publish/package";
import { ZoteroPanel } from "./components/ZoteroPanel";
import { ReferencePanel } from "./components/ReferencePanel";
import type { ZoteroItem } from "./integrations/zotero";
import type { FileKind } from "./publish/package";
import type { Shot } from "./storyboard/types";
import {
  announce,
  conflictHtml,
  externalChanges,
  leave,
  othersHere,
  createProjectFolder,
  lastProject,
  loadProject,
  newSaveState,
  pickProjectFolder,
  rememberProject,
  forgetProject,
  saveProject,
  NotAProjectError,
  type ProjectData,
  type ProjectKind,
  type SceneVersion,
  type Submission,
} from "./project/format";
import {
  initialConceptMaps,
  initialDocs,
  initialNotes,
  initialPostits,
  initialProofs,
  initialSections,
  projectTitle as sampleTitle,
  sampleDrawings,
  sampleTimeline,
  textKinds,
  type BinderNode,
  type ConceptMap,
  type Postit,
  type ProofSuggestion,
  type Section,
  type SectionId,
} from "./data/sample";

// Excalidraw is heavy: it loads only when you open a drawing.
const DrawingView = lazy(() => import("./components/DrawingView"));

type Mode = "writing" | "revision";
type Tab = "notes" | "versions" | "research" | "advisor" | "proof";


function countWords(text: string) {
  return text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
}

function htmlToText(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
}

/** Plain text with one line per paragraph, for the AI, the checks and the comparisons. */
function htmlToLines(html: string) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return [...doc.body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li")]
    .map((el) => (el.textContent ?? "").trim())
    .filter(Boolean)
    .join("\n");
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
const TIMELINE = "timeline:story";
const BOOK = "book:whole";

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
  // `theme` is the writer's choice; `shown` is what is on screen (Notturno while the night timer runs).
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [night, setNight] = useState<NightSchedule>(loadNight);
  const [shown, setShown] = useState<Theme>(() => themeNow(loadTheme(), loadNight()));
  useEffect(() => {
    const check = (fade: boolean) => {
      const next = themeNow(theme, night);
      applyTheme(next, fade);
      setShown(next);
    };
    check(false);
    // Every half minute, and when the Mac wakes up or the window comes back.
    const id = window.setInterval(() => check(true), 30_000);
    const onVisible = () => document.visibilityState === "visible" && check(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [theme, night]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string | undefined>(undefined);
  const [zoteroOpen, setZoteroOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [projectTitle, setProjectTitle] = useState(sampleTitle);
  // The sample project lives only in memory; a real project lives in a `.non` folder.
  const folder = useRef<FileSystemDirectoryHandle | null>(null);
  const saveState = useRef(newSaveState());
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("sample");
  const [reopen, setReopen] = useState<FileSystemDirectoryHandle | null>(null);
  const [isSample, setIsSample] = useState(true);
  const [projectKind, setProjectKind] = useState<ProjectKind>("novel");
  const projectKindRef = useRef(projectKind);
  projectKindRef.current = projectKind;
  // The editor is created once: these refs let its screenplay keys reach the latest app state.
  const splitRef = useRef<(html: string, heading: string) => void>(() => undefined);
  const charactersRef = useRef<string[]>([]);
  /** The revision colour new screenplay text gets, read by the editor on every keystroke. */
  const revisionRef = useRef<RevisionColour | null>(null);
  const headingRef = useRef<Record<string, string>>({});
  const [storyboards, setStoryboards] = useState<Record<string, Shot[]>>({});
  const [sceneView, setSceneView] = useState<"script" | "storyboard">("script");
  const [edits, setEdits] = useState(0);
  const editsRef = useRef(0);
  editsRef.current = edits;
  /** Changes whenever another project folder is opened (the folder itself is a ref). */
  const [folderKey, setFolderKey] = useState(0);
  /** A message about other devices: their changes arrived, or both changed the same text. */
  const [syncNote, setSyncNote] = useState<string | null>(null);
  /** A newer release on GitHub (desktop only, checked at most once a day). */
  const [update, setUpdate] = useState<Update | null>(null);
  useEffect(() => {
    void checkForUpdate().then(setUpdate).catch(() => {});
  }, []);
  const [othersOpen, setOthersOpen] = useState<string[]>([]);
  const savingRef = useRef(false);
  const markDirty = useCallback(() => setEdits((n) => n + 1), []);
  const changeDrawing = useCallback(
    (id: string, els: readonly unknown[]) => {
      drawings.current[id] = els;
      markDirty();
    },
    [markDirty],
  );
  const changeSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  // ⌘, (or Ctrl+,) opens settings, as in Mac apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
      // ⌘⇧F searches the whole project.
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
      }
      // ⌘E exports, as in Scrivener's Compile and most writing apps.
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setExportOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--book-scale", String(textScale[settings.textSize]));
  }, [settings.textSize]);
  const [postits, setPostits] = useState<Record<string, Postit[]>>(initialPostits);
  const [timeline, setTimeline] = useState<Timeline>(sampleTimeline);
  const [notes, setNotes] = useState<Record<string, string>>(initialNotes);
  const drawings = useRef<Record<string, readonly unknown[]>>({});
  const conceptMaps = useRef<Record<string, ConceptMap>>({ ...initialConceptMaps });
  const lastMap = useRef("cm-relazioni");
  const [proofStates, setProofStates] = useState<Record<string, ProofState>>(() =>
    Object.fromEntries(initialProofs.map((p) => [p.id, "open"])),
  );
  const [activeProof, setActiveProof] = useState<string | null>(null);
  // Every finding of this session: the sample's corrections, and what the checks find. They live only in memory.
  const [proofs, setProofs] = useState<ProofSuggestion[]>(initialProofs);
  const proofsRef = useRef(proofs);
  proofsRef.current = proofs;
  const [checks, setChecks] = useState<ChecksState>({ busy: null });
  const checkAbort = useRef<AbortController | null>(null);
  const [aiLog, setAiLog] = useState<AiEvent[]>([]);
  const logAi = useCallback((e: Omit<AiEvent, "id" | "at">) => {
    const ev = aiEvent(e);
    setAiLog((l) => [...l, ev]);
    return ev.id;
  }, []);
  const [versions, setVersions] = useState<Record<string, SceneVersion[]>>({});
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  /** The map of the places kept in the project for offline use (atlas/places.pmtiles). */
  const [atlasTiles, setAtlasTiles] = useState<Blob | undefined>();
  const mapArea = settings.mapArea && atlasTiles ? { info: settings.mapArea, tiles: atlasTiles } : undefined;
  const [bookTab, setBookTab] = useState<BookTab>("rhythm");
  const [galley, setGalley] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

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
    extensions: [
      // No forced empty paragraph at the end: in a screenplay every line must be a screenplay element.
      StarterKit.configure({ trailingNode: false }),
      ProofMark,
      Footnote,
      Citation,
      Screenplay.configure({
        onSplit: (html, heading) => splitRef.current(html, heading),
        characters: () => charactersRef.current,
        revision: () => revisionRef.current,
      }),
    ],
    content: docs.current[selectedId],
    editorProps: {
      attributes: { spellcheck: "false", "aria-label": projectTitle },
      handleClick: (_view, _pos, event) => {
        if (focusNoteOf(event.target as HTMLElement)) return false;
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
      setEdits((n) => n + 1);
      // In a screenplay the scene takes its name from its heading («EST. MOLO – ALBA»).
      if (projectKindRef.current === "screenplay") {
        const heading = editor.state.doc.firstChild?.type.name === "sp_heading" ? editor.state.doc.firstChild.textContent.trim() : "";
        if (heading && headingRef.current[id] !== heading) {
          headingRef.current[id] = heading;
          setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, { title: heading.toUpperCase() }) })));
        }
      }
      // If the author rewrites the marked spot, the correction lapses on its own.
      setProofStates((states) => {
        let changed = false;
        const next = { ...states };
        for (const p of proofsRef.current) {
          if (p.sceneId === id && (next[p.id] ?? "open") === "open" && !findProofRange(editor, p.id)) {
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
    (id: string, focus = true) => {
      if (!editor) return;
      setSelectedId(id);
      setActiveProof(null);
      const target = allNodes.find((n) => n.id === id);
      if (!isText(target) || id === docIdRef.current) return;
      docs.current[docIdRef.current] = editor.getHTML();
      docIdRef.current = id;
      editor.commands.setContent(docs.current[id] ?? "", { emitUpdate: false });
      // Let the page mount before focusing it (not for a new node, whose title is being typed).
      if (focus) requestAnimationFrame(() => editor.commands.focus("start"));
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

  // Importing a manuscript from PDF, Word or OpenDocument.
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
        docs.current[id] = (sc.html ?? sc.paragraphs.map(escapeHtml)).map((p) => `<p>${p}</p>`).join("");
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

  /* ---------- Editing the binder ---------- */

  const [renamingId, setRenamingId] = useState<string | null>(null);
  /** A node just added: selected once it is in the tree. */
  const [pendingSelect, setPendingSelect] = useState<string | null>(null);
  useEffect(() => {
    if (pendingSelect && allNodes.some((n) => n.id === pendingSelect)) {
      select(pendingSelect, pendingSelect !== renamingId);
      setPendingSelect(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSelect, allNodes, select]);
  /** The last deletion, for a few seconds, so it can be undone. */
  const [undo, setUndo] = useState<{ title: string; sections: Section[] } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), 10000);
    return () => window.clearTimeout(id);
  }, [undo]);

  const addNode = (kind: NewKind) => {
    const id = `${{ scene: "sc", chapter: "ch", part: "pt", note: "nt", character: "pc", place: "pl" }[kind]}-${Date.now()}`;
    const title = t(`binder.new.${kind}`);
    const sectionId: SectionId = kind === "note" ? "research" : kind === "character" ? "characters" : kind === "place" ? "places" : "manuscript";
    const node: BinderNode =
      kind === "scene"
        ? { id, kind: "scene", title, status: "todo" }
        : kind === "chapter" || kind === "part"
          ? { id, kind: "folder", title, children: [] }
          : { id, kind, title };
    setSections((secs) =>
      secs.map((sec) => {
        if (sec.id !== sectionId) return sec;
        let at: Place = { end: true };
        if (sectionId === "manuscript") {
          const sel = allNodes.find((n) => n.id === selectedId);
          const path = pathTo(sec.nodes, selectedId);
          const folders = path ? (sel?.kind === "folder" ? [...path, sel] : path) : [];
          if (kind === "scene") {
            if (path && sel?.kind === "scene") at = { after: sel.id };
            else if (folders.length) at = { inside: folders.at(-1)!.id };
            else {
              const last = lastFolder(sec.nodes);
              if (last) at = { inside: last.id };
            }
          } else if (kind === "chapter" && folders.length) at = { after: folders.at(-1)!.id };
          else if (kind === "part" && folders.length) at = { after: folders[0].id };
        } else if (pathTo(sec.nodes, selectedId)) at = { after: selectedId };
        return { ...sec, nodes: insertNode(sec.nodes, node, at) };
      }),
    );
    if (textKinds.includes(node.kind)) docs.current[id] = "";
    setPendingSelect(id);
    setRenamingId(id);
  };

  const deleteNode = (id: string) => {
    const gone = allNodes.find((n) => n.id === id);
    if (!gone) return;
    setUndo({ title: gone.title, sections });
    let removed: string[] = [];
    const next = sections.map((sec) => {
      const r = removeNode(sec.nodes, id);
      removed = removed.concat(r.removed);
      return { ...sec, nodes: r.nodes };
    });
    setSections(next);
    // The open page went: open the first scene that is left, or nothing.
    if (removed.includes(selectedId) || removed.includes(docIdRef.current)) {
      const first = next.flatMap((sec) => flatten(sec.nodes)).find((n) => isText(n));
      if (first) setPendingSelect(first.id);
      else setSelectedId("");
    }
  };

  const binderEdit = {
    renamingId,
    onRenaming: setRenamingId,
    onRename: (id: string, title: string) => patchNode(id, { title }),
    onDelete: deleteNode,
    onMove: (id: string, by: -1 | 1) => setSections((secs) => secs.map((sec) => ({ ...sec, nodes: moveNode(sec.nodes, id, by) }))),
    canMove: (id: string, by: -1 | 1) => sections.some((sec) => canMove(sec.nodes, id, by)),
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

  const sceneProofs = proofs.filter((p) => p.sceneId === docIdRef.current);

  /* ---------- Saving and opening `.non` projects ---------- */

  const collect = async (): Promise<ProjectData> => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const media: Record<string, Blob> = {};
    for (const n of allNodes)
      if (n.kind === "media" && n.src && !saveState.current.mediaOnDisk.has(n.id)) media[n.id] = await (await fetch(n.src)).blob();
    return {
      title: projectTitle,
      kind: projectKind,
      settings: {
        storyYear: settings.storyYear,
        dailyGoal: settings.dailyGoal,
        manuscriptLanguage: settings.manuscriptLanguage,
        dictionary: settings.dictionary,
        ...(settings.tics && { tics: settings.tics }),
        ...(settings.advisorReadsProject && { advisorReadsProject: true }),
        ...(settings.drawer && { drawer: settings.drawer }),
        ...(settings.printLayout && { printLayout: settings.printLayout }),
        ...(settings.epubLayout && { epubLayout: settings.epubLayout }),
        ...(settings.cover && { cover: settings.cover }),
        ...(settings.publish && { publish: settings.publish }),
        ...(settings.production && { production: settings.production }),
        ...(settings.references && { references: settings.references }),
        ...(settings.mapArea && atlasTiles && { mapArea: settings.mapArea }),
      },
      sections,
      docs: docs.current,
      notes,
      postits,
      timeline,
      drawings: drawings.current,
      conceptMaps: conceptMaps.current,
      highlights,
      storyboards,
      media,
      versions,
      aiLog,
      submissions,
      atlasTiles,
    };
  };

  const save = async () => {
    if (!folder.current) return;
    setSaveStatus("saving");
    savingRef.current = true;
    try {
      const { conflicts } = await saveProject(folder.current, await collect(), saveState.current);
      if (conflicts.length) {
        // Both devices changed the same text: ours stays, theirs becomes a version of the item.
        const at = new Date().toISOString();
        setVersions((v) => {
          const next = { ...v };
          conflicts.forEach((c, k) => {
            if (c.nodeId) next[c.nodeId] = [...(next[c.nodeId] ?? []), { id: `v-${Date.now().toString(36)}-${k}`, at, label: t("sync.theirs"), html: conflictHtml(c) }];
          });
          return next;
        });
        setSyncNote(t("sync.conflicts", { count: conflicts.length }));
      }
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    } finally {
      savingRef.current = false;
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const saveStatusRef = useRef(saveStatus);
  saveStatusRef.current = saveStatus;

  // Another device may write to the same folder (iCloud, Dropbox, Syncthing): look when the window comes
  // back and every 15 seconds. Its changes are read in only while nothing here waits to be saved;
  // otherwise the save finds them and keeps both.
  const checkOthers = useRef(async () => {});
  checkOthers.current = async () => {
    const root = folder.current;
    if (!root || savingRef.current || saveStatusRef.current !== "saved") return;
    const changed = await externalChanges(root, saveState.current);
    if (!changed.length) return;
    const before = editsRef.current;
    const { data, state } = await loadProject(root);
    if (folder.current !== root || editsRef.current !== before || saveStatusRef.current !== "saved") return;
    saveState.current = state;
    applyProject(data, false, true);
    setSyncNote(t("sync.updated"));
  };
  useEffect(() => {
    const look = () => void checkOthers.current().catch((e) => console.warn("[sync]", e));
    const id = window.setInterval(look, 15_000);
    window.addEventListener("focus", look);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", look);
    };
  }, []);
  useEffect(() => {
    if (!syncNote) return;
    const id = window.setTimeout(() => setSyncNote(null), 10_000);
    return () => window.clearTimeout(id);
  }, [syncNote]);

  // This device says it has the project open; the others are shown in the status bar.
  useEffect(() => {
    const root = folder.current;
    setOthersOpen([]);
    if (!root) return;
    const me = { id: deviceId(), name: settings.deviceName?.trim() || defaultDeviceName() };
    const beat = async () => {
      await announce(root, me);
      setOthersOpen((await othersHere(root, me.id)).map((d) => d.name));
    };
    const run = () => void beat().catch((e) => console.warn("[presence]", e));
    run();
    const id = window.setInterval(run, 30_000);
    const bye = () => void leave(root, me.id);
    window.addEventListener("beforeunload", bye);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("beforeunload", bye);
      bye();
    };
  }, [folderKey, settings.deviceName]);

  // Autosave: a moment after the last change, the whole project is written to its folder.
  useEffect(() => {
    if (!folder.current) return;
    setSaveStatus("pending");
    const id = window.setTimeout(() => void saveRef.current(), 1200);
    return () => window.clearTimeout(id);
  }, [edits, sections, postits, timeline, notes, highlights, storyboards, versions, aiLog, submissions, settings.storyYear, settings.dailyGoal, settings.dictionary, settings.tics, settings.advisorReadsProject, settings.drawer, settings.manuscriptLanguage, settings.printLayout, settings.epubLayout, settings.cover, settings.publish, settings.production, settings.references, settings.mapArea, atlasTiles, projectTitle]);

  /** `keep`: the same project read again (changes from another device), staying where the writer was. */
  const applyProject = (data: ProjectData, sample = false, keep = false) => {
    setProjectKind(data.kind);
    projectKindRef.current = data.kind;
    headingRef.current = {};
    docs.current = { ...data.docs };
    drawings.current = { ...data.drawings };
    conceptMaps.current = { ...data.conceptMaps };
    setSections(data.sections);
    setNotes(data.notes);
    setPostits(data.postits);
    setTimeline(data.timeline);
    setHighlights(data.highlights);
    setStoryboards(data.storyboards);
    setVersions(data.versions);
    setAiLog(data.aiLog);
    setSubmissions(data.submissions);
    setAtlasTiles(data.atlasTiles);
    // Findings belong to the session: a project opens clean, the sample with its example corrections.
    const startProofs = sample && data.kind === "novel" ? initialProofs : [];
    setProofs(startProofs);
    setProofStates(Object.fromEntries(startProofs.map((p) => [p.id, "open" as ProofState])));
    setChecks({ busy: null });
    if (!keep) setGalley(false);
    if (data.kind !== "screenplay" && !keep) setSceneView("script");
    setProjectTitle(data.title);
    setSettings((s) => ({ ...s, printLayout: undefined, epubLayout: undefined, cover: undefined, publish: undefined, production: undefined, references: undefined, mapArea: undefined, tics: "", advisorReadsProject: false, drawer: undefined, ...data.settings }));
    const counts = Object.fromEntries(Object.entries(data.docs).map(([id, html]) => [id, countWords(htmlToText(html))]));
    setWordCounts(counts);
    const scenes = data.sections.find((s) => s.id === "manuscript")?.nodes ?? [];
    const sceneIds = flatten(scenes).filter((n) => n.kind === "scene").map((n) => n.id);
    initialManuscriptWords.current = sceneIds.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
    const all = flatten(data.sections.flatMap((s) => s.nodes));
    const stay = keep && all.some((n) => n.id === docIdRef.current) ? docIdRef.current : null;
    const first = stay ?? sceneIds[0] ?? all[0]?.id ?? "";
    const { from, to } = editor?.state.selection ?? { from: 0, to: 0 };
    docIdRef.current = first;
    editor?.commands.setContent(docs.current[first] ?? "", { emitUpdate: false });
    if (stay && editor) {
      // The cursor stays where it was, as far as the new text allows.
      const end = editor.state.doc.content.size;
      editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
    }
    if (!stay) setSelectedId(first);
    setIsSample(sample);
  };

  const openFolder = async (handle: FileSystemDirectoryHandle) => {
    const { data, state } = await loadProject(handle);
    folder.current = handle;
    setFolderKey((k) => k + 1);
    saveState.current = state;
    applyProject(data);
    setSaveStatus("saved");
    setReopen(null);
    await rememberProject(handle);
  };

  // Projects opened from the Finder (double-click on a .non, or dropped on the Dock icon).
  const openFolderRef = useRef(openFolder);
  openFolderRef.current = openFolder;
  useEffect(() => {
    // Wait for the editor: opening a project fills it.
    if (!isDesktop() || !editor) return;
    let stop: (() => void) | undefined;
    const take = async () => {
      const { invoke } = await import("@tauri-apps/api/core");
      const paths = await invoke<string[]>("opened_projects");
      const last = paths.filter((p) => p.endsWith(".non")).at(-1);
      if (last) await openFolderRef.current(asHandle(last)).catch((e) => console.error(e));
    };
    void (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      stop = await listen("project-opened", () => void take());
      await take();
    })();
    return () => stop?.();
  }, [editor]);

  const projectActions = {
    // Saves what is on screen (the sample too) into a new `.non` folder, then keeps saving there.
    saveAs: async (title: string) => {
      const handle = await createProjectFolder(title);
      folder.current = handle;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      setProjectTitle(title);
      setIsSample(false);
      await rememberProject(handle);
      await save();
    },
    create: async (title: string, kind: ProjectKind) => {
      const handle = await createProjectFolder(title);
      folder.current = handle;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      const sceneId = `sc-${Date.now()}`;
      const empty: ProjectData = {
        title,
        kind,
        settings: { storyYear: new Date().getFullYear(), dailyGoal: settings.dailyGoal, manuscriptLanguage: settings.manuscriptLanguage, dictionary: "" },
        sections: [
          { id: "manuscript", nodes: [{ id: sceneId, kind: "scene", title: t("project.firstScene"), status: "todo" }] },
          { id: "research", nodes: [] },
          { id: "characters", nodes: [] },
          { id: "places", nodes: [] },
          { id: "maps", nodes: [] },
          { id: "drawings", nodes: [] },
        ],
        docs: { [sceneId]: kind === "screenplay" ? `<p data-sp="heading"></p>` : "" },
        notes: {},
        postits: {},
        timeline: emptyTimeline(),
        drawings: {},
        conceptMaps: {},
        highlights: {},
        storyboards: {},
        media: {},
        versions: {},
        aiLog: [],
        submissions: [],
      };
      applyProject(empty);
      await rememberProject(handle);
      await saveProject(handle, empty, saveState.current);
      setSaveStatus("saved");
    },
    open: async () => {
      const handle = await pickProjectFolder();
      await openFolder(handle);
    },
    // The two samples live in memory only, to see the difference between a novel and a screenplay.
    sample: (kind: ProjectKind) => {
      folder.current = null;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      setSaveStatus("sample");
      applyProject(
        {
          title: sampleTitle,
          kind,
          settings: { storyYear: 1923, dailyGoal: settings.dailyGoal, manuscriptLanguage: "it", dictionary: settings.dictionary },
          sections: kind === "screenplay" ? screenplaySections : initialSections,
          docs: kind === "screenplay" ? screenplayAllDocs : initialDocs,
          notes: initialNotes,
          postits: initialPostits,
          timeline: kind === "screenplay" ? emptyTimeline() : sampleTimeline,
          drawings: {},
          conceptMaps: initialConceptMaps,
          highlights: {},
          storyboards: kind === "screenplay" ? sampleStoryboards : {},
          media: {},
          versions: {},
          aiLog: [],
          submissions: [],
        },
        true,
      );
      void forgetProject();
    },
    reopen: async () => {
      if (!reopen) return;
      if ((await reopen.requestPermission({ mode: "readwrite" })) === "granted") await openFolder(reopen);
    },
  };

  // On start, reopen the last project if the browser still lets us in; otherwise offer to.
  useEffect(() => {
    if (!editor) return;
    void (async () => {
      const handle = await lastProject();
      if (!handle) return;
      if ((await handle.queryPermission({ mode: "readwrite" })) === "granted") await openFolder(handle).catch(() => undefined);
      else setReopen(handle);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Development only: lets automated tests save and open a project in the browser's private storage (OPFS).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__nonpaper = {
      saveToOpfs: async (name: string) => {
        const root = await navigator.storage.getDirectory();
        const handle = await root.getDirectoryHandle(`${name}.non`, { create: true });
        folder.current = handle;
        setFolderKey((k) => k + 1);
        saveState.current = newSaveState();
        setIsSample(false);
        await save();
        return "ok";
      },
      openFromOpfs: async (name: string) => {
        const root = await navigator.storage.getDirectory();
        await openFolder(await root.getDirectoryHandle(`${name}.non`));
        return "ok";
      },
    };
  });
  const node = allNodes.find((n) => n.id === selectedId);
  const docNode = allNodes.find((n) => n.id === docIdRef.current);
  const isScript = projectKind === "screenplay" && docNode?.kind === "scene";
  const shots = storyboards[docIdRef.current] ?? [];
  charactersRef.current = flatten(sections.find((s) => s.id === "characters")?.nodes ?? [])
    .filter((n) => n.kind === "character")
    .map((n) => n.title.split(/\s+/)[0].toUpperCase());
  // A second scene heading opens a new scene right after the current one in the binder.
  splitRef.current = (html, heading) => {
    const id = `sc-${Date.now()}`;
    const current = docIdRef.current;
    const insertAfter = (nodes: BinderNode[]): BinderNode[] =>
      nodes.flatMap((n) =>
        n.id === current
          ? [n, { id, kind: "scene" as const, title: heading.toUpperCase() || t("project.firstScene"), status: "todo" as const }]
          : n.children
            ? [{ ...n, children: insertAfter(n.children) }]
            : [n],
      );
    if (editor) docs.current[current] = editor.getHTML();
    docs.current[id] = html;
    headingRef.current[id] = heading;
    setSections((secs) => secs.map((s) => ({ ...s, nodes: insertAfter(s.nodes) })));
    docIdRef.current = id;
    setSelectedId(id);
    editor?.commands.setContent(html, { emitUpdate: true });
    requestAnimationFrame(() => editor?.commands.focus("end"));
  };
  const scriptPages = (ids: string[]) => ids.reduce((n, id) => n + estimatePages(docs.current[id] ?? ""), 0);
  // Adopting a "what if": its cards become empty scenes right after the scene it starts from, to be written.
  const adoptWhatIf = (w: WhatIf) => {
    const from = allNodes.find((n) => n.id === w.from);
    const stamp = Date.now().toString(36);
    const added: BinderNode[] = w.cards.map((c, i) => ({
      id: `sc-${stamp}-${i}`,
      title: c.title,
      kind: "scene",
      status: "todo",
      synopsis: c.synopsis || undefined,
      when: from?.when,
      plotlines: from?.plotlines,
    }));
    for (const n of added) docs.current[n.id] = projectKind === "screenplay" ? `<p data-sp="heading"></p>` : "";
    const insert = (list: BinderNode[]): BinderNode[] => {
      const i = list.findIndex((n) => n.id === w.from);
      if (i >= 0) return [...list.slice(0, i + 1), ...added, ...list.slice(i + 1)];
      return list.map((n) => (n.children ? { ...n, children: insert(n.children) } : n));
    };
    setSections((secs) => secs.map((s) => (s.id === "manuscript" ? { ...s, nodes: insert(s.nodes) } : s)));
    markDirty();
  };
  const places = flatten(sections.find((s) => s.id === "places")!.nodes).filter((n) => n.kind === "place");
  const patchNode = (id: string, patch: Partial<BinderNode>) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, patch) })));
  const movePlace = (id: string, lat: number, lng: number) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, { lat, lng }) })));
  const view: "text" | "board" | "drawing" | "media" | "atlas" | "map" | "timeline" | "book" = selectedId === BOOK
    ? "book"
    : selectedId === ATLAS
    ? "atlas"
    : selectedId === TIMELINE
    ? "timeline"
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
  // Only while a scene is on screen: on the board, maps or places the storyboard is not the active view.
  const storyboardOn = view === "text" && isScript && sceneView === "storyboard";
  // Leaving the scene (board, maps, places…) forgets the storyboard: a scene opened from there opens on the page.
  useEffect(() => {
    if (view !== "text") setSceneView("script");
  }, [view]);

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
    {
      id: "page",
      icon: FileText,
      active: view === "text" && !storyboardOn,
      go: () => {
        setSceneView("script");
        select(docIdRef.current);
      },
    },
    // Only screenplays have shots: the storyboard follows the scene you are writing.
    ...(projectKind === "screenplay"
      ? [
          {
            id: "storyboard",
            icon: Clapperboard,
            active: storyboardOn,
            go: () => {
              setSceneView("storyboard");
              const scene = isScript ? docIdRef.current : manuscriptIds[0];
              if (scene) select(scene);
            },
          },
        ]
      : []),
    {
      id: "board",
      icon: LayoutGrid,
      active: view === "board",
      go: () => {
        const target = parentFolder(docIdRef.current) ?? firstFolder;
        if (target) setSelectedId(target);
      },
    },
    { id: "timeline", icon: GanttChart, active: view === "timeline", go: () => setSelectedId(TIMELINE) },
    { id: "maps", icon: Network, active: view === "map", go: () => setSelectedId(lastMap.current) },
    { id: "places", icon: MapPin, active: view === "atlas", go: () => setSelectedId(ATLAS) },
    { id: "book", icon: BookOpen, active: view === "book", go: () => setSelectedId(BOOK) },
  ];
  const folderWords = (n?: BinderNode): number =>
    !n ? 0 : n.kind === "folder" ? (n.children ?? []).reduce((s, c) => s + folderWords(c), 0) : (wordCounts[n.id] ?? 0);
  const tabs: Tab[] = mode === "revision" ? ["notes", "versions", "research", "advisor", "proof"] : ["notes", "versions"];
  const activeTab: Tab = tabs.includes(tab) ? tab : "notes";

  const handleAccept = (p: ProofSuggestion) => {
    if (!editor || p.replacement === undefined) return;
    acceptProof(editor, p.id, p.replacement);
    setProofStates((s) => ({ ...s, [p.id]: "accepted" }));
    // How much of the text the correction changed, for the authorship statement.
    if (p.logId) setAiLog((l) => settle(l, p.logId!, "accepted", { chars: Math.max(p.original.length, p.replacement!.length) }));
    setActiveProof(null);
  };

  const handleKeep = (p: ProofSuggestion) => {
    if (!editor) return;
    // A word the dictionary did not know, kept as it is: it joins the writer's dictionary, and its
    // other marks in the scene go too.
    const same = p.kind === "spelling" ? proofsRef.current.filter((q) => q.kind === "spelling" && q.original.toLowerCase() === p.original.toLowerCase() && (proofStates[q.id] ?? "open") === "open") : [p];
    if (p.kind === "spelling") {
      const dict = settings.dictionary.split("\n").map((w) => w.trim()).filter(Boolean);
      if (!dict.some((w) => w.toLowerCase() === p.original.toLowerCase())) changeSettings({ dictionary: [...dict, p.original].join("\n") });
    }
    for (const q of same) keepOriginal(editor, q.id);
    setProofStates((s) => ({ ...s, ...Object.fromEntries(same.map((q) => [q.id, q.replacement === undefined ? "seen" : "kept"])) }));
    if (p.logId) setAiLog((l) => settle(l, p.logId!, p.replacement === undefined ? "seen" : "rejected"));
    setActiveProof(null);
  };

  /* ---------- Checks: proofreader, historian, repetitions ---------- */

  const sceneText = () => (editor ? textIndex(editor.state.doc).text : "");
  const placeNames = () => places.map((p) => p.title);
  const setupAi = () => {
    setSettingsSection("local");
    setSettingsOpen(true);
  };
  const runCheck = async (kind: CheckKind) => {
    if (!editor) return;
    const sceneId = docIdRef.current;
    const text = sceneText();
    if (!text.trim()) return;
    // A check that runs again replaces its own open findings in this scene.
    const sameKind = (p: ProofSuggestion) =>
      p.sceneId === sceneId &&
      (kind === "spelling" ? p.kind === "spelling" : kind === "proof" ? p.replacement !== undefined && p.kind !== "spelling" : kind === "anachronism" ? p.kind === "anachronism" : ["echo", "adverb", "tic"].includes(p.kind));
    const stale = proofsRef.current.filter((p) => sameKind(p) && (proofStates[p.id] ?? "open") === "open");
    // Out of the list first: once their marks go, they must not show up as "no longer applies".
    setProofs((all) => all.filter((p) => !stale.includes(p)));
    proofsRef.current = proofsRef.current.filter((p) => !stale.includes(p));
    clearFindings(editor, new Set(stale.map((p) => p.id)));
    const keep = (list: ProofSuggestion[]) => {
      if (docIdRef.current !== sceneId) return;
      const placed = new Set(markFindings(editor, list));
      const shown = list.filter((f) => placed.has(f.id));
      setProofs((all) => [...all, ...shown]);
      setProofStates((s) => ({ ...s, ...Object.fromEntries(shown.map((f) => [f.id, "open" as ProofState])) }));
      setChecks({ busy: null, clean: shown.length ? undefined : kind });
    };
    if (kind === "repetition") {
      const tics = settings.tics.split("\n").map((w) => w.trim()).filter(Boolean);
      const found = findRepetitions(text, settings.manuscriptLanguage, { tics });
      keep(
        found.map((f, i) => ({
          id: `rp-${Date.now().toString(36)}-${i}`,
          sceneId,
          kind: f.kind,
          original: text.slice(f.start, f.end),
          at: f.start,
          note: f.kind === "echo" && f.first !== undefined ? t("proof.echoNote", { count: text.slice(f.first, f.start).split(/\s+/).length }) : "",
          by: "nonpaper",
        })),
      );
      return;
    }
    if (kind === "spelling") {
      const speller = spellerFor(settings.manuscriptLanguage);
      if (!speller) {
        setChecks({ busy: null, error: { kind, message: "no-dictionary" } });
        return;
      }
      setChecks({ busy: kind });
      try {
        const dictionary = settings.dictionary.split("\n").map((w) => w.trim()).filter(Boolean);
        const names = flatten(sections.flatMap((s) => s.nodes)).map((n) => n.title);
        const found = await findMisspellings(text, await speller, namesToIgnore(names, dictionary));
        const stamp = Date.now().toString(36);
        keep(
          found.map((f, i) => ({
            id: `sp-${stamp}-${i}`,
            sceneId,
            kind: "spelling" as const,
            original: f.word,
            at: f.start,
            ...(f.suggestions.length && { replacement: f.suggestions[0] }),
            note:
              f.suggestions.length > 1
                ? t("proof.spellingOthers", { words: f.suggestions.slice(1, 4).join(", ") })
                : f.suggestions.length
                  ? t("proof.spellingNote")
                  : t("proof.spellingNone"),
            by: "nonpaper",
          })),
        );
      } catch (e) {
        setChecks({ busy: null, error: { kind, message: e instanceof Error ? e.message : String(e) } });
      }
      return;
    }
    checkAbort.current?.abort();
    const ctrl = (checkAbort.current = new AbortController());
    setChecks({ busy: kind });
    const model = await localModelFor(settings.ollamaUrl, settings.localModels.proof, "proof");
    if (!model) {
      setChecks({ busy: null, error: { kind, message: "no-model" } });
      return;
    }
    try {
      const opts = { ollamaUrl: settings.ollamaUrl, model, signal: ctrl.signal, onProgress: (done: number, total: number) => setChecks({ busy: kind, progress: { done, total } }) };
      const dictionary = settings.dictionary.split("\n").map((w) => w.trim()).filter(Boolean);
      const found =
        kind === "proof"
          ? await proofread(text, sceneId, { manuscript: settings.manuscriptLanguage, notes: i18n.language, dictionary }, opts)
          : await findAnachronisms(text, sceneId, { year: settings.storyYear, places: placeNames(), notes: i18n.language }, opts);
      if (ctrl.signal.aborted) return;
      // Every proposal goes in the AI log, to be settled when the writer decides.
      const logged = found.map((f) => ({
        ...f,
        logId: logAi({
          role: kind === "proof" ? "proofreader" : "advisor",
          by: model,
          about: sceneId,
          what: f.replacement !== undefined ? `${f.original} → ${f.replacement}` : `«${f.original}»`,
          outcome: "proposed",
        }),
      }));
      keep(logged);
    } catch (e) {
      if (!ctrl.signal.aborted) setChecks({ busy: null, error: { kind, message: e instanceof Error ? e.message : String(e) } });
    }
  };
  const cancelCheck = () => {
    checkAbort.current?.abort();
    setChecks({ busy: null });
  };

  /* ---------- Research and the advisor ---------- */

  const titleOf = (id: string) => allNodes.find((n) => n.id === id)?.title ?? id;
  const manuscriptScenes = (): BookScene[] => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    return manuscriptIds.map((id) => {
      const n = allNodes.find((x) => x.id === id)!;
      return { id, title: n.title, text: htmlToLines(docs.current[id] ?? ""), when: n.when };
    });
  };
  const characterNodes = flatten(sections.find((s) => s.id === "characters")?.nodes ?? []).filter((n) => n.kind === "character");
  const people = () =>
    characterNodes.map((n) => ({ id: n.id, name: n.title, born: n.born, text: htmlToLines(docs.current[n.id] ?? "") }));

  const research = async (agentId: string, question: string, signal: AbortSignal): Promise<ResearchAnswer> => {
    const localModel = agentId === "ollama" || agentId === "manuscript" ? await localModelFor(settings.ollamaUrl, settings.localModels.advisor, "advisor") : null;
    if (agentId === "manuscript") {
      if (editor) docs.current[docIdRef.current] = editor.getHTML();
      const ids = [...manuscriptIds, ...characterNodes.map((n) => n.id), ...places.map((p) => p.id)];
      return askManuscript(question, passagesOf(docs.current, ids), titleOf, { lang: i18n.language, ollamaUrl: settings.ollamaUrl, model: localModel, signal });
    }
    const answer = await askAgent(agentId, question, {
      keys: settings.apiKeys,
      models: settings.agentModels,
      geminiFallback: settings.geminiFallback,
      customUrl: settings.customAgentUrl,
      lang: i18n.language,
      ollamaUrl: settings.ollamaUrl,
      localModel,
      signal,
    });
    logAi({ role: "researcher", by: answer.by, what: question.length > 80 ? `${question.slice(0, 78)}…` : question, outcome: "proposed" });
    return answer;
  };

  const advisorContext = (withProject: boolean): AdvisorContext => {
    const ctx: AdvisorContext = { title: docNode?.title ?? "", scene: sceneText() };
    if (!withProject) return ctx;
    const sheets = people().map((p) => `${p.name}${p.born ? ` (born ${p.born})` : ""}: ${p.text}`);
    const placeSheets = places.map((p) => `${p.title}: ${htmlToLines(docs.current[p.id] ?? "")}`);
    const order = manuscriptScenes().map((s) => `- ${s.title}${s.when ? ` (${s.when})` : ""}${allNodes.find((n) => n.id === s.id)?.synopsis ? `: ${allNodes.find((n) => n.id === s.id)!.synopsis}` : ""}`);
    const dialogue = manuscriptScenes()
      .filter((s) => s.id !== docIdRef.current)
      .flatMap((s) => dialogueOf(s.text).slice(0, 12).map((l) => `(${s.title}) ${l}`))
      .slice(0, 80);
    ctx.project = [
      sheets.length && `Characters:\n${sheets.join("\n")}`,
      placeSheets.length && `Places:\n${placeSheets.join("\n")}`,
      order.length && `Scenes in order:\n${order.join("\n")}`,
      dialogue.length && `Dialogue from other scenes:\n${dialogue.join("\n")}`,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 24000);
    return ctx;
  };

  /* ---------- Opening a quote or a passage ---------- */

  const openQuote = (docId: string, quote: string) => {
    setSelectedId(docId);
    select(docId);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!editor) return;
        const { text, posAt } = textIndex(editor.state.doc);
        const i = locate(text, { original: quote });
        const from = i >= 0 ? posAt(i) : null;
        const to = i >= 0 ? posAt(i + quote.length, true) : null;
        if (from !== null && to !== null) editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
      }),
    );
  };
  const openPassage = (docId: string, paragraph: number) => {
    select(docId);
    setSelectedId(docId);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const blocks = [...(editor?.view.dom.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li") ?? [])].filter((b) => b.textContent?.trim());
        const el = blocks[paragraph] as HTMLElement | undefined;
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        if (el) {
          el.classList.add("passage-flash");
          window.setTimeout(() => el.classList.remove("passage-flash"), 1600);
        }
      }),
    );
  };

  /* ---------- Versions of a scene ---------- */

  const snapshot = (label: string) => {
    if (!editor) return;
    const id = docIdRef.current;
    const html = editor.getHTML().replace(/<span[^>]*data-proof-id[^>]*>([\s\S]*?)<\/span>/g, "$1");
    setVersions((v) => ({ ...v, [id]: [...(v[id] ?? []), { id: `v-${Date.now().toString(36)}`, at: new Date().toISOString(), label: label || undefined, html }] }));
  };
  const restoreVersion = (v: SceneVersion) => {
    if (!editor) return;
    // The text on screen is saved first, so going back can be undone.
    snapshot(t("versions.beforeRestore"));
    editor.commands.setContent(v.html, { emitUpdate: true });
  };

  /* ---------- Search and replace ---------- */

  const searchDocs = () => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    return allNodes.filter((n) => isText(n)).map((n) => ({ id: n.id, title: n.title, html: docs.current[n.id] ?? "" }));
  };
  const applyReplacements = (changes: Record<string, string>) => {
    for (const [id, html] of Object.entries(changes)) {
      docs.current[id] = html;
      setWordCounts((w) => ({ ...w, [id]: countWords(htmlToText(html)) }));
      if (id === docIdRef.current) editor?.commands.setContent(html, { emitUpdate: false });
    }
    markDirty();
  };

  /* ---------- The book: characters kept, the statement, the galley ---------- */

  const keepCharacter = (c: CharacterProposal) => {
    const id = `ch-${Date.now().toString(36)}`;
    // The sheet holds only the book's own words, each with the scene it comes from.
    docs.current[id] =
      `<p><em>${escapeHtml(t("book.characters.sheetIntro"))}</em></p>` +
      c.quotes.map((q) => `<blockquote><p>${escapeHtml(q.quote)}</p></blockquote><p>${escapeHtml(titleOf(q.docId))}</p>`).join("");
    setWordCounts((w) => ({ ...w, [id]: c.quotes.reduce((n, q) => n + countWords(q.quote), 0) }));
    setSections((secs) => secs.map((s) => (s.id === "characters" ? { ...s, nodes: [...s.nodes, { id, kind: "character", title: c.name }] } : s)));
  };
  const makeCertificate = async () => {
    const text = manuscriptScenes().map((s) => s.text).join("\n\n");
    const df = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" });
    const bytes = await certificatePdf(
      { title: projectTitle, author: settings.author, language: settings.manuscriptLanguage, words: manuscriptWords, text, log: aiLog, paper: i18n.language.startsWith("en") ? "letter" : "a4" },
      {
        heading: t("certificate.heading"),
        work: settings.author ? t("certificate.workBy", { title: projectTitle, author: settings.author }) : t("certificate.work", { title: projectTitle }),
        date: t("certificate.date", { date: df.format(new Date()) }),
        intro: t("certificate.intro", { title: projectTitle }),
        rule: t("certificate.rule"),
        numbersTitle: t("certificate.numbersTitle"),
        roles: {
          proofreader: t("book.log.roles.proofreader"),
          advisor: t("book.log.roles.advisor"),
          researcher: t("book.log.roles.researcher"),
          sketch: t("book.log.roles.sketch"),
          continuity: t("book.log.roles.continuity"),
          characters: t("book.log.roles.characters"),
          cover: t("book.log.roles.cover"),
        },
        proposals: (n) => t("certificate.proposals", { count: n }),
        corrections: (o) => t("certificate.corrections", o),
        wordsTitle: t("certificate.wordsTitle"),
        words: (n) => t("certificate.words", { count: n }),
        modelsTitle: t("certificate.modelsTitle"),
        none: t("certificate.none"),
        period: (a, b) => t("certificate.period", { from: df.format(new Date(a)), to: df.format(new Date(b)) }),
        limits: t("certificate.limits"),
        fingerprint: t("certificate.fingerprint"),
        footer: t("certificate.footer"),
      },
    );
    await download(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${projectTitle} - ${t("certificate.file")}.pdf`);
  };
  const galleyItems = (): GalleyItem[] => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const out: GalleyItem[] = [];
    const walk = (nodes: BinderNode[]) => {
      for (const n of nodes) {
        if (n.kind === "folder") {
          out.push({ id: n.id, title: n.title, level: 0 });
          walk(n.children ?? []);
        } else if (n.kind === "scene") out.push({ id: n.id, title: n.title, level: 1, html: docs.current[n.id] ?? "" });
      }
    };
    walk(sections.find((s) => s.id === "manuscript")?.nodes ?? []);
    return out;
  };
  const drawerClosed = !!settings.drawer && new Date(settings.drawer.until) > new Date();

  const handleFocusProof = (id: string) => {
    setActiveProof(id);
    if (editor) revealProof(editor, id);
  };

  const getSelection = () => {
    if (!editor) return "";
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, " ").trim();
  };

  /** A reference from Zotero becomes a research note: bibliography entry, abstract, link. */
  const addReference = (it: ZoteroItem) => {
    const id = `rs-${Date.now()}`;
    docs.current[id] =
      `<p><strong>${escapeHtml(it.title)}</strong></p>` +
      (it.bib ? `<p>${escapeHtml(it.bib)}</p>` : "") +
      (it.abstract ? `<blockquote><p>${escapeHtml(it.abstract)}</p></blockquote>` : "") +
      (it.url ? `<p><a href="${escapeHtml(it.url)}">${escapeHtml(it.url)}</a></p>` : "") +
      `<p>Zotero</p>`;
    setWordCounts((w) => ({ ...w, [id]: countWords(`${it.bib} ${it.abstract ?? ""}`) }));
    setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, { id, kind: "note", title: it.title || it.citation }] } : s)));
  };

  /**
   * Cites a Zotero work at the cursor: a footnote in note styles (Chicago notes), the citation in the text
   * in author–date styles, "(Rossi 2020)". The work joins the project's references, for the bibliography.
   */
  const citeReference = (it: ZoteroItem) => {
    if (!editor) return;
    changeSettings({ references: { ...settings.references, [it.key]: { title: it.title, citation: it.citation, bib: it.bib } } });
    const citation = it.citation || it.title;
    const at = editor.state.selection.to;
    if (/^\(.*\)$/.test(citation.trim()))
      editor.chain().focus().insertContentAt(at, [{ type: "text", text: " " }, { type: "text", text: citation.trim(), marks: [{ type: "citation", attrs: { cite: it.key } }] }]).run();
    else editor.chain().focus().insertContentAt(at, { type: "footnote", attrs: { note: citation, cite: it.key } }).run();
  };

  const saveResearch = (agentName: string, question: string, answer: ResearchAnswer) => {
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
  // What exports start from: the latest text, in binder order.
  useEffect(() => {
    revisionRef.current = activeRevision(settings.production)?.colour ?? null;
  }, [settings.production]);

  /** Freezes the screenplay's pages and scene numbers: every paragraph first gets a lasting id. */
  const lockScript = async () => {
    const { withPids } = await import("./screenplay/elements");
    for (const id of manuscriptIds) if (docs.current[id]) docs.current[id] = withPids(docs.current[id]);
    if (editor) {
      docs.current[docIdRef.current] = withPids(editor.getHTML());
      editor.commands.setContent(docs.current[docIdRef.current], { emitUpdate: false });
    }
    const src = exportSource();
    const { lockScreenplay } = await import("./export/screenplayPdf");
    const lng = src.language;
    const paper = lng.startsWith("it") ? "a4" : "letter";
    const lock = await lockScreenplay(src, paper, { writtenBy: "", more: t("export.labels.more", { lng }), contd: t("export.labels.contd", { lng }) });
    changeSettings({ production: { ...settings.production, lock } });
  };

  const citedTitles = useMemo(() => Object.fromEntries(Object.entries(settings.references ?? {}).map(([k, w]) => [k, w.title || w.citation])), [settings.references]);
  const exportSource = (): ExportSource => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const chapters = chaptersOf(sections.find((s) => s.id === "manuscript")?.nodes ?? [], docs.current);
    return {
      title: projectTitle,
      author: settings.author,
      language: settings.manuscriptLanguage,
      kind: projectKind,
      chapters,
      storyboards,
      words: manuscriptWords,
      references: settings.references,
      cited: citedIn(chapters.flatMap((c) => c.scenes.map((s) => docs.current[s.id] ?? ""))),
      noteLabels: { notes: t("export.labels.notes", { lng: settings.manuscriptLanguage }), bibliography: t("export.labels.bibliography", { lng: settings.manuscriptLanguage }) },
    };
  };
  /** Pages and trim of the book as laid out for print: the spine of the cover depends on them. */
  const bookPages = async () => {
    const layout = settings.printLayout ?? presets[settings.manuscriptLanguage === "it" ? "cartella" : "shunn"];
    const { manuscriptPdf } = await import("./export/manuscriptPdf");
    const { PDFDocument } = await import("pdf-lib");
    const bytes = await manuscriptPdf({ ...exportSource() }, layout, { by: "", aboutWords: () => "", charsAndCartelle: () => "" });
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    return { pages, trim: { width: layout.page.width, height: layout.page.height } };
  };
  /** The files a store asks for, built from the latest text, the saved layouts and the cover. */
  const bookFile = async (kind: FileKind): Promise<Uint8Array> => {
    const src = exportSource();
    const lng = src.language;
    const nf = new Intl.NumberFormat(lng);
    const isbn = settings.publish?.isbnPrint;
    const text = { title: projectTitle, author: settings.author, isbn: isbn && isbnValid(isbn) ? isbn : undefined };
    const design = settings.cover ?? coverDefault;
    if (kind === "epub") {
      const { toEpub } = await import("./export/epub");
      const { ebookCoverBlob } = await import("./cover/render");
      const jpeg = new Uint8Array(await (await ebookCoverBlob(design, text)).arrayBuffer());
      const labels = {
        contents: t("export.labels.contents", { lng }),
        start: t("export.labels.start", { lng }),
        landmarks: t("export.labels.landmarks", { lng }),
        titlePage: t("export.labels.titlePage", { lng }),
        summary: t("export.labels.a11ySummary", { lng }),
        cover: t("export.labels.cover", { lng }),
      };
      return toEpub(src, settings.epubLayout ?? epubDefault, labels, jpeg);
    }
    if (kind === "coverJpg") {
      const { ebookCoverBlob } = await import("./cover/render");
      return new Uint8Array(await (await ebookCoverBlob(design, text)).arrayBuffer());
    }
    if (kind === "coverPdf") {
      const { printCoverPdf } = await import("./cover/render");
      const { coverGeometry } = await import("./cover/spec");
      const book = await bookPages();
      return printCoverPdf(design, text, coverGeometry({ platform: design.platform, trim: book.trim, pages: book.pages, paper: design.paper, ingramSpine: design.ingramSpine }), {
        cmyk: design.platform === "ingram",
      });
    }
    const layout = settings.printLayout ?? presets[settings.manuscriptLanguage === "it" ? "cartella" : "shunn"];
    const { manuscriptPdf } = await import("./export/manuscriptPdf");
    return manuscriptPdf(src, layout, {
      by: t("export.labels.by", { lng }),
      aboutWords: (n) => t("export.labels.aboutWords", { n: nf.format(n), lng }),
      charsAndCartelle: (chars, c) => t("export.labels.charsAndCartelle", { chars: nf.format(chars), count: c, lng }),
    });
  };
  const written = Math.max(0, manuscriptWords - initialManuscriptWords.current);
  const openProofs = sceneProofs.filter((p) => proofStates[p.id] === "open").length;
  const nf = new Intl.NumberFormat(i18n.language);

  // The notebook page on the side: the open item's, or the view's own (Places and Timeline have no item).
  const notePage = node
    ? { id: node.id, title: node.title }
    : view === "atlas" || view === "timeline"
      ? { id: selectedId, title: t(view === "atlas" ? "views.places" : "views.timeline") }
      : undefined;
  const showPanel = panelOpen && view !== "drawing" && view !== "map" && view !== "book" && !galley;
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
        <ProjectMenu
          title={projectTitle}
          isSample={isSample}
          kind={projectKind}
          onExport={() => setExportOpen(true)}
          reopenName={reopen?.name}
          onRename={setProjectTitle}
          actions={projectActions}
          notAProject={(e) => e instanceof NotAProjectError}
        />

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
            onClick={() => setSearchOpen(true)}
            aria-haspopup="dialog"
            title={`${t("search.open")} (⌘⇧F)`}
            aria-label={t("search.open")}
            className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <Search size={16} aria-hidden />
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
              onAdd={addNode}
              screenplay={projectKind === "screenplay"}
              {...binderEdit}
            />
          </aside>
        )}

        <main
          className={`desk-surface min-h-0 ${galley || view === "book" || view === "drawing" || view === "atlas" || view === "map" || view === "timeline" || (view === "media" && node?.mime === "application/pdf") ? "overflow-hidden" : "overflow-y-auto px-6 py-10"}`}
        >
          {/* The page stays mounted even when you look at something else: the editor keeps its state. */}
          <article
            hidden={view !== "text" || storyboardOn || galley || (drawerClosed && docNode?.kind === "scene")}
            className={`manuscript sheet relative mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.5rem,6vw,5rem)] pt-14 pb-24 ${isScript ? "screenplay" : ""}`}
          >
            {isScript && editor && (
              <ScreenplayBar
                editor={editor}
                production={settings.production}
                onProduction={(production) => changeSettings({ production })}
                onLock={lockScript}
              />
            )}
            <header className={`sheet-title ${isScript ? "mb-6" : "mb-8"}`}>
              {/* In a screenplay the heading is already the first line of the scene. */}
              {!isScript && <h1 className="font-display text-[30px] leading-tight font-medium">{docNode?.title}</h1>}
              {docNode?.synopsis && (
                <p className="mt-2 font-book text-[15px] text-graphite italic">
                  <span className="sr-only">{t("editor.synopsis")}: </span>
                  {docNode.synopsis}
                </p>
              )}
              {docNode?.status && (
                <p className="mt-3 text-[12.5px] text-graphite">{t(`status.${docNode.status}`)}</p>
              )}
              {docNode?.kind === "scene" && (
                <SceneStrip
                  scene={docNode}
                  places={places}
                  characters={characterNodes}
                  text={htmlToText(docs.current[docNode.id] ?? "")}
                  onPatch={patchNode}
                />
              )}
              {docNode?.kind === "character" && <BornField node={docNode} onPatch={patchNode} />}
            </header>
            {/* Mounted only when the page is visible: Leaflet can't measure a hidden container. */}
            {view === "text" && docNode?.kind === "place" && (
              <PlaceMap
                key={docNode.id}
                place={docNode}
                places={places}
                year={settings.storyYear}
                area={mapArea}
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
            {/* Notes at the foot of the sheet, for prose (a screenplay has none). */}
            {editor && !isScript && docNode?.kind === "scene" && <NotesFoot editor={editor} version={edits} cited={citedTitles} />}
          </article>
          {view === "text" && !storyboardOn && !galley && !(drawerClosed && docNode?.kind === "scene") && (
            <ReadAloud
              language={settings.manuscriptLanguage}
              text={() => {
                const sel = getSelection();
                return sel || sceneText();
              }}
            />
          )}
          {view === "text" && !storyboardOn && !galley && !(drawerClosed && docNode?.kind === "scene") && (
            <DictationButton
              engine={settings.dictationEngine}
              url={settings.dictationUrl}
              model={settings.dictationModel}
              language={settings.manuscriptLanguage}
              onText={(text) => editor?.chain().focus().insertContent(text + " ").run()}
              onOpenSettings={() => {
                setSettingsSection("dictation");
                setSettingsOpen(true);
              }}
            />
          )}

          {view === "text" && !galley && drawerClosed && docNode?.kind === "scene" && (
            <div className="mx-auto mt-16 max-w-[34rem] rounded-md bg-paper p-8 text-center shadow-[0_0_0_1px_var(--color-rule)]">
              <Archive size={28} className="mx-auto text-graphite" aria-hidden />
              <p className="mt-4 font-display text-[22px] leading-snug">
                {t("book.drawer.closedUntil", { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(new Date(settings.drawer!.until)) })}
              </p>
              <p className="mt-2 text-[14px] text-graphite">{t("book.drawer.closedHint")}</p>
              <button type="button" onClick={() => changeSettings({ drawer: undefined })} className="mt-5 rounded-md border border-rule px-3 py-1.5 text-[13px] hover:border-graphite">
                {t("book.drawer.openNow")}
              </button>
            </div>
          )}

          {galley && (
            <GalleyView
              items={galleyItems()}
              title={projectTitle}
              author={settings.author}
              language={settings.manuscriptLanguage}
              onClose={() => setGalley(false)}
              onOpen={(id) => {
                setGalley(false);
                select(id);
              }}
            />
          )}

          {view === "book" && !galley && (
            <BookView
              tab={bookTab}
              onTab={setBookTab}
              scenes={manuscriptScenes}
              people={people}
              ollamaUrl={settings.ollamaUrl}
              model={settings.localModels.advisor}
              onSetupAi={setupAi}
              onOpen={select}
              onOpenQuote={openQuote}
              onKeepCharacter={keepCharacter}
              aiLog={aiLog}
              onLog={logAi}
              onCertificate={makeCertificate}
              submissions={submissions}
              onSubmissions={setSubmissions}
              drawer={settings.drawer}
              onDrawer={(drawer) => changeSettings({ drawer })}
              onGalley={() => {
                changeSettings({ drawer: settings.drawer && new Date(settings.drawer.until) <= new Date() ? undefined : settings.drawer });
                setGalley(true);
              }}
              title={projectTitle}
              author={settings.author}
              cover={settings.cover}
              onCover={(cover) => changeSettings({ cover })}
              settings={settings}
              bookPages={bookPages}
              language={settings.manuscriptLanguage}
              publish={settings.publish}
              onPublish={(publish) => changeSettings({ publish })}
              printLayout={settings.printLayout}
              buildFile={bookFile}
              onSetupLinks={() => {
                setSettingsSection("links");
                setSettingsOpen(true);
              }}
              onSetupCover={() => {
                setSettingsSection("images");
                setSettingsOpen(true);
              }}
            />
          )}

          {view === "text" && storyboardOn && docNode && (
            <StoryboardView
              key={docNode.id}
              heading={docNode.title}
              sceneHtml={docs.current[docNode.id] ?? ""}
              shots={shots}
              onChange={(list) => setStoryboards((b) => ({ ...b, [docNode.id]: list }))}
              ai={{ ollamaUrl: settings.ollamaUrl, model: settings.localModels.storyboard }}
              onAiOutcome={(count, outcome, by) =>
                logAi({ role: "sketch", by, about: docNode.id, what: t("storyboard.ai.logged", { count }), outcome })
              }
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
                key={`${node.id}-${shown}`}
                id={node.id}
                title={node.title}
                saved={drawings.current[node.id]}
                skeleton={sampleDrawings[node.id]}
                onChange={changeDrawing}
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

          {view === "atlas" && (
            <Atlas
              places={places}
              onOpen={select}
              area={mapArea}
              onCreateAt={(title, lat, lng) => {
                const id = `pl-${Date.now()}`;
                setSections((secs) => secs.map((sec) => (sec.id === "places" ? { ...sec, nodes: [...sec.nodes, { id, kind: "place", title, lat, lng }] } : sec)));
                docs.current[id] = "";
                setPendingSelect(id);
              }}
              onArea={(a) => {
                setAtlasTiles(a?.tiles);
                changeSettings({ mapArea: a?.info });
              }}
            />
          )}

          {view === "timeline" && (
            <TimelineView
              manuscript={sections.find((s) => s.id === "manuscript")!.nodes}
              timeline={timeline}
              onTimeline={setTimeline}
              onScene={(id, patch) => setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, patch) })))}
              onOpen={select}
              onAdopt={adoptWhatIf}
            />
          )}

          {view === "map" && node && (
            <ConceptMapView
              key={`${node.id}-${shown}`}
              id={node.id}
              title={node.title}
              map={conceptMaps.current[node.id] ?? { nodes: [], edges: [] }}
              linkable={linkable}
              onChange={(id, map) => {
                conceptMaps.current[id] = map;
                markDirty();
              }}
              onOpen={select}
            />
          )}
        </main>

        {showPanel && (
          <aside aria-label={t("panel.label")} className="flex min-h-0 flex-col border-l border-rule bg-chrome">
            <div role="tablist" className="flex overflow-x-auto border-b border-rule px-1.5">
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setTab(id)}
                  className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2 py-2.5 text-[13px] ${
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
              {activeTab === "notes" && notePage && (
                <NotesPanel
                  key={notePage.id}
                  title={notePage.title}
                  value={notes[notePage.id] ?? ""}
                  onChange={(v) => setNotes((n) => ({ ...n, [notePage.id]: v }))}
                />
              )}
              {activeTab === "versions" && docNode && isText(docNode) && (
                <VersionsPanel
                  key={docNode.id}
                  title={docNode.title}
                  versions={versions[docNode.id] ?? []}
                  current={sceneText}
                  toText={htmlToLines}
                  onSnapshot={snapshot}
                  onRestore={restoreVersion}
                  onDelete={(vid) => setVersions((v) => ({ ...v, [docNode.id]: (v[docNode.id] ?? []).filter((x) => x.id !== vid) }))}
                />
              )}
              {activeTab === "research" && zoteroOpen && (
                <ZoteroPanel
                  zotero={settings.zotero}
                  apiKey={settings.apiKeys.zotero}
                  onBack={() => setZoteroOpen(false)}
                  onAdd={addReference}
                  onCite={editor && !isScript && docNode?.kind === "scene" ? citeReference : undefined}
                  onSetup={() => {
                    setSettingsSection("links");
                    setSettingsOpen(true);
                  }}
                />
              )}
              {activeTab === "research" && referenceOpen && (
                <ReferencePanel
                  settings={settings}
                  onBack={() => setReferenceOpen(false)}
                  onLog={logAi}
                  onKeep={({ blob, by, description }) => {
                    const id = `md-${Date.now()}`;
                    const title = description.length > 60 ? `${description.slice(0, 58)}…` : description;
                    setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, { id, kind: "media", title, src: URL.createObjectURL(blob), mime: blob.type || "image/png", aiBy: by }] } : s)));
                  }}
                  onSetup={() => {
                    setSettingsSection("images");
                    setSettingsOpen(true);
                  }}
                />
              )}
              {activeTab === "research" && !zoteroOpen && !referenceOpen && (
                <ResearchPanel
                  onZotero={() => setZoteroOpen(true)}
                  onReference={() => setReferenceOpen(true)}
                  getSelection={getSelection}
                  onSave={saveResearch}
                  enabledAgents={settings.enabledAgents}
                  ask={research}
                  onOpenPassage={openPassage}
                  onSetupAgent={(id) => {
                    setSettingsSection(id === "manuscript" || id === "ollama" ? "local" : "agents");
                    setSettingsOpen(true);
                  }}
                />
              )}
              {activeTab === "advisor" && (
                <AdvisorPanel
                  key={docIdRef.current}
                  sceneId={docIdRef.current}
                  context={advisorContext}
                  ollamaUrl={settings.ollamaUrl}
                  model={settings.localModels.advisor}
                  readsProject={settings.advisorReadsProject}
                  onReadsProject={(advisorReadsProject) => changeSettings({ advisorReadsProject })}
                  onSetupAi={setupAi}
                  onAdvice={(persona, by, question) =>
                    logAi({ role: "advisor", by, about: docIdRef.current, what: `${t(`advisor.personas.${persona}`)}: ${question.length > 60 ? `${question.slice(0, 58)}…` : question}`, outcome: "proposed" })
                  }
                />
              )}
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
                  onSeen={handleKeep}
                  checks={checks}
                  onRun={(k) => void runCheck(k)}
                  onCancel={cancelCheck}
                  onSetupAi={setupAi}
                  canRun={!!docNode && isText(docNode) && (wordCounts[docIdRef.current] ?? 0) > 0}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        source={exportSource}
        docs={() => docs.current}
        author={settings.author}
        onAuthor={(author) => changeSettings({ author })}
        printLayout={settings.printLayout}
        onPrintLayout={(printLayout) => changeSettings({ printLayout })}
        epubLayout={settings.epubLayout}
        onEpubLayout={(epubLayout) => changeSettings({ epubLayout })}
        hasCover={!!settings.cover}
        production={settings.production}
        cover={async () => {
          if (!settings.cover) return undefined;
          const { ebookCoverBlob } = await import("./cover/render");
          return new Uint8Array(await (await ebookCoverBlob(settings.cover, { title: projectTitle, author: settings.author })).arrayBuffer());
        }}
      />

      <SearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        docs={searchDocs}
        onReplace={applyReplacements}
        onOpen={(id, text) => openQuote(id, text)}
      />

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
          saveTheme(th);
          setTheme(th);
        }}
        night={night}
        nightNow={shown === "notturno" && theme !== "notturno"}
        onNight={(n) => {
          saveNight(n);
          setNight(n);
        }}
        settings={settings}
        onChange={changeSettings}
      />

      {/* Status bar */}
      <footer className="flex items-center gap-5 border-t border-rule px-4 text-[12.5px] text-graphite tabular-nums">
        {view === "text" && docNode?.kind === "scene" && !isScript && (
          <span>{t("footer.scene", { count: wordCounts[docIdRef.current] ?? 0 })}</span>
        )}
        {storyboardOn && (
          <span>
            {t("storyboard.footer", {
              count: shots.length,
              time: `${Math.floor(shots.reduce((n, x) => n + x.seconds, 0) / 60)}:${String(shots.reduce((n, x) => n + x.seconds, 0) % 60).padStart(2, "0")}`,
            })}
          </span>
        )}
        {view === "text" && isScript && !storyboardOn && (
          <span>{t("screenplay.length", { pages: nf.format(Math.round(scriptPages([docIdRef.current]) * 10) / 10) })}</span>
        )}
        {projectKind === "screenplay" && (
          <span>{t("screenplay.total", { count: Math.max(1, Math.round(scriptPages(manuscriptIds))) })}</span>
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
        {othersOpen.length > 0 && (
          <span className="ml-auto text-pencil-blue" title={t("sync.othersHint")}>
            {t("sync.others", { names: othersOpen.join(", "), count: othersOpen.length })}
          </span>
        )}
        {update && (
          <span className={othersOpen.length ? "flex items-center gap-2" : "ml-auto flex items-center gap-2"} role="status">
            {t("update.available", { version: update.version })}
            <button type="button" onClick={() => void openUrl(update.url)} className="text-pencil-blue underline underline-offset-2">
              {t("update.download")}
            </button>
            <button
              type="button"
              onClick={() => {
                skipUpdate(update.version);
                setUpdate(null);
              }}
              className="hover:text-ink"
            >
              {t("update.skip")}
            </button>
          </span>
        )}
        {undo && (
          <span className={othersOpen.length || update ? "flex items-center gap-2" : "ml-auto flex items-center gap-2"} role="status">
            {t("binder.edit.deleted", { title: undo.title })}
            <button
              type="button"
              onClick={() => {
                setSections(undo.sections);
                setUndo(null);
              }}
              className="text-pencil-blue underline underline-offset-2"
            >
              {t("binder.edit.undo")}
            </button>
          </span>
        )}
        {syncNote && (
          <span className={othersOpen.length || update || undo ? "" : "ml-auto"} role="status">
            {syncNote}
          </span>
        )}
        <span className={othersOpen.length || syncNote || update || undo ? "" : "ml-auto"}>
          {t(`project.status.${saveStatus}`, { name: folder.current?.name ?? "" })}
        </span>
      </footer>
    </div>
  );
}
