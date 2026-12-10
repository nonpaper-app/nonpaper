import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Clapperboard, DoorClosed, DoorOpen, FileText, GanttChart, LayoutGrid, MapPin, Network, PanelLeft, PanelRight, Settings2 } from "lucide-react";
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
import { TimelineView } from "./components/TimelineView";
import { emptyTimeline, type Timeline, type WhatIf } from "./timeline/types";
import { ProofMark, acceptProof, findProofRange, keepOriginal, revealProof } from "./editor/proofMark";
import { applyTheme, loadNight, loadTheme, saveNight, saveTheme, themeNow, type NightSchedule, type Theme } from "./theme";
import { Logo } from "./components/Logo";
import { DictationButton } from "./components/DictationButton";
import { SettingsDialog } from "./components/SettingsDialog";
import { defaultSettings, textScale, type Settings } from "./settings";
import { ProjectMenu, type SaveStatus } from "./components/ProjectMenu";
import { Screenplay } from "./screenplay/elements";
import { estimatePages } from "./screenplay/fountain";
import { ScreenplayBar } from "./components/ScreenplayBar";
import { screenplayAllDocs, screenplaySections } from "./data/sampleScreenplay";
import { sampleStoryboards } from "./data/sampleStoryboard";
import { StoryboardView } from "./components/StoryboardView";
import { ExportDialog } from "./components/ExportDialog";
import { chaptersOf, type ExportSource } from "./export/source";
import type { Shot } from "./storyboard/types";
import {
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
const TIMELINE = "timeline:story";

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
  const headingRef = useRef<Record<string, string>>({});
  const [storyboards, setStoryboards] = useState<Record<string, Shot[]>>({});
  const [sceneView, setSceneView] = useState<"script" | "storyboard">("script");
  const [edits, setEdits] = useState(0);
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
      Screenplay.configure({
        onSplit: (html, heading) => splitRef.current(html, heading),
        characters: () => charactersRef.current,
      }),
    ],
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

  // The proofreading suggestions are sample data: they only belong to the sample project.
  const sceneProofs = isSample ? initialProofs.filter((p) => p.sceneId === docIdRef.current) : [];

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
        ...(settings.printLayout && { printLayout: settings.printLayout }),
        ...(settings.epubLayout && { epubLayout: settings.epubLayout }),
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
    };
  };

  const save = async () => {
    if (!folder.current) return;
    setSaveStatus("saving");
    try {
      await saveProject(folder.current, await collect(), saveState.current);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  // Autosave: a moment after the last change, the whole project is written to its folder.
  useEffect(() => {
    if (!folder.current) return;
    setSaveStatus("pending");
    const id = window.setTimeout(() => void saveRef.current(), 1200);
    return () => window.clearTimeout(id);
  }, [edits, sections, postits, timeline, notes, highlights, storyboards, settings.storyYear, settings.dailyGoal, settings.dictionary, settings.manuscriptLanguage, settings.printLayout, settings.epubLayout, projectTitle]);

  const applyProject = (data: ProjectData, sample = false) => {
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
    if (data.kind !== "screenplay") setSceneView("script");
    setProjectTitle(data.title);
    setSettings((s) => ({ ...s, printLayout: undefined, epubLayout: undefined, ...data.settings }));
    const counts = Object.fromEntries(Object.entries(data.docs).map(([id, html]) => [id, countWords(htmlToText(html))]));
    setWordCounts(counts);
    const scenes = data.sections.find((s) => s.id === "manuscript")?.nodes ?? [];
    const sceneIds = flatten(scenes).filter((n) => n.kind === "scene").map((n) => n.id);
    initialManuscriptWords.current = sceneIds.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
    const first = sceneIds[0] ?? flatten(data.sections.flatMap((s) => s.nodes))[0]?.id ?? "";
    docIdRef.current = first;
    editor?.commands.setContent(docs.current[first] ?? "", { emitUpdate: false });
    setSelectedId(first);
    setIsSample(sample);
  };

  const openFolder = async (handle: FileSystemDirectoryHandle) => {
    const { data, state } = await loadProject(handle);
    folder.current = handle;
    saveState.current = state;
    applyProject(data);
    setSaveStatus("saved");
    setReopen(null);
    await rememberProject(handle);
  };

  const projectActions = {
    // Saves what is on screen (the sample too) into a new `.non` folder, then keeps saving there.
    saveAs: async (title: string) => {
      const handle = await createProjectFolder(title);
      folder.current = handle;
      saveState.current = newSaveState();
      setProjectTitle(title);
      setIsSample(false);
      await rememberProject(handle);
      await save();
    },
    create: async (title: string, kind: ProjectKind) => {
      const handle = await createProjectFolder(title);
      folder.current = handle;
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
  const movePlace = (id: string, lat: number, lng: number) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, { lat, lng }) })));
  const view: "text" | "board" | "drawing" | "media" | "atlas" | "map" | "timeline" = selectedId === ATLAS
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
  ];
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
  // What exports start from: the latest text, in binder order.
  const exportSource = (): ExportSource => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    return {
      title: projectTitle,
      author: settings.author,
      language: settings.manuscriptLanguage,
      kind: projectKind,
      chapters: chaptersOf(sections.find((s) => s.id === "manuscript")?.nodes ?? [], docs.current),
      storyboards,
      words: manuscriptWords,
    };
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
          className={`desk-surface min-h-0 ${view === "drawing" || view === "atlas" || view === "map" || view === "timeline" || (view === "media" && node?.mime === "application/pdf") ? "overflow-hidden" : "overflow-y-auto px-6 py-10"}`}
        >
          {/* The page stays mounted even when you look at something else: the editor keeps its state. */}
          <article
            hidden={view !== "text" || storyboardOn}
            className={`manuscript sheet relative mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.5rem,6vw,5rem)] pt-14 pb-24 ${isScript ? "screenplay" : ""}`}
          >
            {isScript && editor && <ScreenplayBar editor={editor} />}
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
          {view === "text" && !storyboardOn && (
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

          {view === "text" && storyboardOn && docNode && (
            <StoryboardView
              key={docNode.id}
              heading={docNode.title}
              sceneHtml={docs.current[docNode.id] ?? ""}
              shots={shots}
              onChange={(list) => setStoryboards((b) => ({ ...b, [docNode.id]: list }))}
              ai={{ ollamaUrl: settings.ollamaUrl, model: settings.localModels.storyboard }}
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

          {view === "atlas" && <Atlas places={places} onOpen={select} />}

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
              {activeTab === "notes" && notePage && (
                <NotesPanel
                  key={notePage.id}
                  title={notePage.title}
                  value={notes[notePage.id] ?? ""}
                  onChange={(v) => setNotes((n) => ({ ...n, [notePage.id]: v }))}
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
        <span className="ml-auto">
          {t(`project.status.${saveStatus}`, { name: folder.current?.name ?? "" })}
        </span>
      </footer>
    </div>
  );
}
