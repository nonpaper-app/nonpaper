import { isNarrow, isTight, useNarrow, useTight } from "./narrow";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { asHandle, isDesktop, pathOf } from "./desktop/tauriFs";
import { canMove, copyNode, findNode, insertNode, lastFolder, moveNode, nextSibling, pathTo, relocate, removeNode, sortChildren, ungroup, type Place } from "./data/tree";
import { openUrl } from "./publish/handoff";
import { checkForUpdate, skipUpdate, type Update } from "./desktop/updates";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import Typography from "@tiptap/extension-typography";
import { TextStyleKit } from "@tiptap/extension-text-style";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { ParagraphFormat } from "./editor/paragraphFormat";
import { EditorTools } from "./editor/tools";
import { wordsOf } from "./editor/completion";
import { pageRatio } from "./editor/pageView";
import { applyEditorPrefs, editorPrefs } from "./editor/prefs";
import { useCommands, useKeyHint, useShortcutKeys } from "./commands";
import { Ruler } from "./components/Ruler";
import { ListMarkers } from "./editor/lists";
import { CurrentBlock } from "./editor/currentBlock";
import { Composition } from "./components/Composition";
import { Inspector } from "./components/Inspector";
import { Continuous, Outliner, outlineDefault, type OutlineColumn } from "./components/Outliner";
import { GoalsDialog } from "./components/GoalsDialog";
import { ScriptFormatDialog } from "./components/ScriptFormatDialog";
import { TemplatesDialog } from "./components/TemplatesDialog";
import { WritingTools, type ToolTab } from "./components/WritingTools";
import { pickOutside } from "./media/outside";
import { copyToProject, CopyError, pickItems } from "./project/copyTo";
import { fromTemplate, makeTemplate, type Template, type TemplateParts } from "./project/templates";
import { ownCss, ownFlow, ownIn } from "./screenplay/own";
import { clock, useSessionTimer } from "./tools/sessionTimer";
import { QuickReference } from "./components/QuickReference";
import { ListsProvider, LIST_COLORS, defaultStatuses, useLists } from "./project/lists";
import { dayOf, recordDay, shiftDay, writtenOn } from "./project/goals";
import { checkHouse, defaultHouse } from "./text/houseStyle";
import { fromText } from "./text/fromText";
import { openDocument } from "./editor/openDocument";
import { SecondPane } from "./components/SecondPane";
import { LayoutsMenu } from "./components/LayoutsMenu";
import { safeHtml } from "./text/safeHtml";
import { getHTMLFromFragment } from "@tiptap/core";
import { importScrivener, NotAScrivenerProjectError } from "./import/scrivener";
import { pickScrivener } from "./import/scrivenerFolder";
import { ScrivenerReport, type ScrivReportState } from "./components/ScrivenerReport";
import { Annotation, Comment, COMMENT_COLORS, commentsIn, countableText, withoutAnnotations } from "./editor/comments";
import { CommentsPanel } from "./components/CommentsPanel";
import { transcribe } from "./ai/dictation";
import { X, Archive, BookOpen, Clapperboard, DoorClosed, DoorOpen, FileText, GanttChart, LayoutGrid, MapPin, Maximize2, Network, PanelLeft, PanelRight, Search, Settings2 } from "lucide-react";
import { Binder, type NewKind, type SortKey } from "./components/Binder";
import { ResearchPanel } from "./components/ResearchPanel";
import { AdvisorPanel } from "./components/AdvisorPanel";
import { ProofPanel, type CheckKind, type ChecksState, type ProofState } from "./components/ProofPanel";
import { VersionsPanel } from "./components/VersionsPanel";
import { SearchDialog, type SearchDoc } from "./components/SearchDialog";
import { WebPageDialog } from "./components/WebPageDialog";
import { importTextFile, isTextFile } from "./import/materials";
import type { WebPage } from "./import/webPage";
import { useBackups } from "./project/useBackups";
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
import { Board, boardModes, type BoardMode } from "./components/Board";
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
import { CharStyle, ParagraphStyles, defaultStyles, stylesCss, type TypeStyle } from "./editor/styles";
import { StylesDialog } from "./components/StylesDialog";
import { ProjectMenu, type SaveStatus } from "./components/ProjectMenu";
import { Screenplay, type RevisionColour } from "./screenplay/elements";
import { activeRevision } from "./screenplay/production";
import { Citation, Footnote } from "./editor/notes";
import { NotesFoot, focusNoteOf } from "./components/NotesFoot";
import { findMisspellings, namesToIgnore, spellerFor } from "./text/spelling";
import { defaultDeviceName, deviceId } from "./project/device";
import { estimatePages } from "./screenplay/fountain";
import { blankScene, panelCount, spokenMinutes, type ScriptFormat, type ScriptKind } from "./screenplay/formats";
import { scriptGuide } from "./screenplay/guide";
import { ScreenplayBar } from "./components/ScreenplayBar";
import { FormatBar, fileToDataUrl } from "./components/FormatBar";
import { screenplayAllDocs, screenplaySections, scriptSamples } from "./data/sampleScreenplay";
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
import type { FileKind, Store } from "./publish/package";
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
  hasWords,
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
  matters,
  textKinds,
  type Matter,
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
type Tab = "info" | "notes" | "comments" | "versions" | "research" | "advisor" | "proof";


function countWords(text: string) {
  return text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
}

/** The words of a scene: annotations are notes to self, they do not count. */
function htmlToText(html: string) {
  return withoutAnnotations(html).replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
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

/** A document with a page: a text, or a folder (its own text). */
const hasPage = (n: BinderNode) => textKinds.includes(n.kind) || n.kind === "folder";
/** The views that are not documents of the project. */
const isCanvas = (id: string) => !id || [DRAFT, BOOK, ATLAS, TIMELINE, MAPS].includes(id);
const isText = (n?: BinderNode) => !!n && textKinds.includes(n.kind);

const ATLAS = "atlas:places";
const TIMELINE = "timeline:story";
/** The maps view of a project that has none yet. */
const MAPS = "maps:none";
const BOOK = "book:whole";
/** The board of the whole manuscript: its top level, for projects with scenes outside any folder. */
const DRAFT = "board:manuscript";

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
  const tight = useTight();
  const narrow = useNarrow();
  const [binderOpen, setBinderOpen] = useState(() => !isNarrow());
  const [panelOpen, setPanelOpen] = useState(() => !isTight());
  // A window made smaller keeps the page: what would now cover it closes.
  useEffect(() => {
    if (tight) setPanelOpen(false);
  }, [tight]);
  useEffect(() => {
    if (narrow) setBinderOpen(false);
  }, [narrow]);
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
  const [composing, setComposing] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [toolTab, setToolTab] = useState<ToolTab | null>(null);
  const [templates, setTemplates] = useState<"new" | "save" | null>(null);
  const [boardMode, setBoardMode] = useState<BoardMode>("cards");
  /** The document kept in sight in its own panel. */
  const [referenceId, setReferenceId] = useState<string | null>(null);
  /** The folder whose own text is on the page; any other folder opens its board. */
  const [folderPage, setFolderPage] = useState<string | null>(null);
  /** The document beside the first one, and the documents kept as tabs. */
  const [besideId, setBesideId] = useState<string | null>(null);
  const [docTabs, setDocTabs] = useState<string[]>([]);
  const pane = useRef<HTMLElement>(null);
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
  /** The kind of script, which decides what Enter and Tab do. */
  const scriptFormatRef = useRef<ScriptFormat>("film");
  scriptFormatRef.current = settings.scriptFormat ?? "film";
  // A script format of the writer's own, over the one it starts from.
  const ownScript = useMemo(() => ownIn({ ownScripts: settings.ownScripts, ownScript: settings.ownScript }), [settings.ownScripts, settings.ownScript]);
  const ownScriptRef = useRef(ownScript);
  ownScriptRef.current = ownScript;
  const scriptStart = ownScript ? ownFlow(ownScript) : settings.scriptFormat;
  const [ownScriptsOpen, setOwnScriptsOpen] = useState(false);
  const headingRef = useRef<Record<string, string>>({});
  const [storyboards, setStoryboards] = useState<Record<string, Shot[]>>({});
  const [sceneView, setSceneView] = useState<"script" | "storyboard">("script");
  const [edits, setEdits] = useState(0);
  const editsRef = useRef(0);
  editsRef.current = edits;
  /** Changes whenever another project folder is opened (the folder itself is a ref). */
  const [folderKey, setFolderKey] = useState(0);
  useBackups(folder, folderKey);
  /** A message about other devices: their changes arrived, or both changed the same text. */
  const [syncNote, setSyncNote] = useState<string | null>(null);
  /** A newer release on GitHub (desktop only, checked at most once a day). */
  const [update, setUpdate] = useState<Update | null>(null);
  /** "Update and restart" in progress, or failed (then the notice offers the download instead). */
  const [installing, setInstalling] = useState<"busy" | "failed" | null>(null);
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

  // What the keyboard shortcuts do here; the list, the keys and the writer's changes are in commands.ts.
  useShortcutKeys();
  useCommands({
    settings: () => setSettingsOpen(true),
    search: () => setSearchOpen(true),
    export: () => setExportOpen(true),
    compose: () => setComposing((c) => !c),
    previous: () => moves.current.walkTo(-1),
    next: () => moves.current.walkTo(1),
    back: () => moves.current.go(-1),
    forward: () => moves.current.go(1),
  });
  const hint = useKeyHint();
  const ownPage = editorPrefs.use();
  useEffect(() => applyEditorPrefs(ownPage), [ownPage]);

  useEffect(() => {
    document.documentElement.style.setProperty("--book-scale", String(textScale[settings.textSize]));
  }, [settings.textSize]);
  // The project's typographic styles, as a style sheet for the page: change a style, every paragraph follows.
  const typeStyles: TypeStyle[] = settings.styles ?? defaultStyles((k) => t(`styles.defaults.${k}`));
  const styleName = (s: TypeStyle) => s.name || t(`styles.builtin.${s.id}`);
  const [stylesOpen, setStylesOpen] = useState<false | { focus?: { id: string } | { from: TypeStyle["kind"] } }>(false);
  const typeCss = stylesCss(typeStyles);
  useEffect(() => {
    let el = document.getElementById("np-type-styles");
    if (!el) {
      el = document.createElement("style");
      el.id = "np-type-styles";
      document.head.append(el);
    }
    el.textContent = typeCss;
  }, [typeCss]);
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
  // Folders with a text of their own count as scenes do. A string, so that typing does not rebuild the list.
  const textFolders = allNodes.filter((n) => n.kind === "folder" && (wordCounts[n.id] ?? 0) > 0).map((n) => n.id).join(" ");
  const withText = useMemo(() => textFolders.split(" "), [textFolders]);
  const manuscriptIds = useMemo(
    () => flatten(sections.find((s) => s.id === "manuscript")!.nodes).filter((n) => (n.kind === "scene" && !n.matter) || (n.kind === "folder" && withText.includes(n.id))).map((n) => n.id),
    [sections, withText],
  );
  const initialManuscriptWords = useRef(
    manuscriptIds.reduce((sum, id) => sum + countWords(htmlToText(initialDocs[id] ?? "")), 0),
  );

  const toolWords = useMemo(() => {
    const names = sections.filter((s) => s.id === "characters" || s.id === "places").flatMap((s) => flatten(s.nodes)).map((n) => n.title);
    return wordsOf([...names, settings.dictionary]);
  }, [sections, settings.dictionary]);
  // What the writing tools ask for: the language, the names to complete, the shape of the page, revision colours.
  const toolsRef = useRef({ language: "it", words: [] as string[], ratio: 1.54, revise: (_c: RevisionColour | null) => {} });
  toolsRef.current = {
    language: settings.manuscriptLanguage,
    words: toolWords,
    ratio: pageRatio(settings.printLayout),
    revise: (c) => {
      const p = settings.production ?? {};
      const same = p.revisions?.at(-1)?.colour === c;
      changeSettings({
        production: c ? { ...p, revising: true, revisions: same ? p.revisions : [...(p.revisions ?? []), { colour: c, date: new Date().toISOString().slice(0, 10) }] } : { ...p, revising: false },
      });
    },
  };
  const editor = useEditor({
    extensions: [
      // No forced empty paragraph at the end: in a screenplay every line must be a screenplay element.
      StarterKit.configure({ trailingNode: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https" } }),
      TableKit.configure({ table: { resizable: false } }),
      Image.configure({ allowBase64: true }),
      // Word-like formatting: font, size and colour on the words, highlight in several colours.
      Highlight.configure({ multicolor: true }),
      TextStyleKit.configure({ lineHeight: false, backgroundColor: false }),
      Subscript,
      Superscript,
      ParagraphFormat,
      ListMarkers,
      CurrentBlock,
      // Options read the latest state through a ref: the editor is created once.
      EditorTools.configure({
        language: () => toolsRef.current.language,
        words: () => toolsRef.current.words,
        pageRatio: () => toolsRef.current.ratio,
        revision: { now: () => revisionRef.current, set: (c) => toolsRef.current.revise(c) },
      }),
      Comment,
      Annotation,
      ParagraphStyles,
      CharStyle,
      TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
      // Typographic quotes, apostrophes, dashes and ellipses as the writer types; nothing else (no arrows, fractions, ©).
      Typography.configure({
        ...(settings.manuscriptLanguage === "it"
          ? { openDoubleQuote: "«", closeDoubleQuote: "»" }
          : { openDoubleQuote: "“", closeDoubleQuote: "”" }),
        leftArrow: false, rightArrow: false, copyright: false, trademark: false, servicemark: false, registeredTrademark: false,
        oneHalf: false, plusMinus: false, notEqual: false, laquo: false, raquo: false, multiplication: false,
        superscriptTwo: false, superscriptThree: false, oneQuarter: false, threeQuarters: false,
      }),
      ProofMark,
      Footnote,
      Citation,
      Screenplay.configure({
        onSplit: (html, heading) => splitRef.current(html, heading),
        characters: () => charactersRef.current,
        revision: () => revisionRef.current,
        format: () => scriptFormatRef.current,
        flow: () => (ownScriptRef.current ? ownFlow(ownScriptRef.current) : null),
      }),
    ],
    content: docs.current[selectedId],
    editorProps: {
      attributes: { spellcheck: "false", "aria-label": projectTitle },
      // Pictures pasted or dropped into the text go in as pictures (saved to media/inline/), not as files.
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length || !view.state.schema.nodes.image) return false;
        void Promise.all(files.map(fileToDataUrl)).then((srcs) => {
          for (const [i, src] of srcs.entries())
            view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.nodes.image.create({ src, alt: files[i].name.replace(/\.[^.]+$/, "") })));
        });
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (moved || !files.length || !view.state.schema.nodes.image) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from;
        event.preventDefault();
        void Promise.all(files.map(fileToDataUrl)).then((srcs) => {
          let pos = at;
          for (const [i, src] of srcs.entries()) {
            const node = view.state.schema.nodes.image.create({ src, alt: files[i].name.replace(/\.[^.]+$/, "") });
            view.dispatch(view.state.tr.insert(pos, node));
            pos += node.nodeSize;
          }
        });
        return true;
      },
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
      setWordCounts((w) => ({ ...w, [id]: countWords(countableText(editor.state.doc)) }));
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

  /** Puts a document on the main page. The one beside gives way when it is the same: no text is open twice. */
  const show = useCallback(
    (id: string, focus = true) => {
      if (!editor) return;
      setSelectedId(id);
      setActiveProof(null);
      if (id === docIdRef.current) return;
      const before = docIdRef.current;
      docs.current[before] = editor.getHTML();
      setBesideId((b) => (b === id ? before : b));
      docIdRef.current = id;
      openDocument(editor, docs.current[id] ?? "");
      // Let the page mount before focusing it (not for a new node, whose title is being typed).
      if (focus) requestAnimationFrame(() => editor.commands.focus("start"));
    },
    [editor],
  );
  const select = useCallback(
    (id: string, focus = true) => {
      setFolderPage(null);
      if (isText(allNodes.find((n) => n.id === id))) return show(id, focus);
      setSelectedId(id);
      setActiveProof(null);
    },
    [show, allNodes],
  );
  // Picking something on a small screen shows it: the binder was in front.
  useEffect(() => {
    if (isNarrow()) setBinderOpen(false);
  }, [selectedId]);
  const openFolderText = (id: string) => {
    setFolderPage(id);
    show(id);
  };
  const openBeside = (id: string) => {
    if (id === docIdRef.current) return; // it is already on the page
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    setBesideId(id);
    // Two pages need the room of the side panel.
    if (window.innerWidth < 1700) setPanelOpen(false);
    if (view !== "text") select(docIdRef.current);
  };

  // Where the writer has been, as in a browser; and the document before or after in the binder.
  const visits = useRef({ list: [] as string[], at: -1 });
  useEffect(() => {
    const v = visits.current;
    if (v.list[v.at] === selectedId) return;
    v.list = [...v.list.slice(0, v.at + 1), selectedId].slice(-100);
    v.at = v.list.length - 1;
  }, [selectedId]);
  const go = (step: 1 | -1) => {
    const v = visits.current;
    for (let at = v.at + step; at >= 0 && at < v.list.length; at += step) {
      const id = v.list[at];
      // Skip what was deleted since; the views (board, timeline…) are not documents and always there.
      if (id === selectedId || (!allNodes.some((n) => n.id === id) && ![DRAFT, BOOK, ATLAS, TIMELINE, MAPS].includes(id))) continue;
      v.at = at;
      return select(id);
    }
  };
  const walkTo = (step: 1 | -1) => {
    const ids = sections.filter((s) => s.id !== "trash").flatMap((s) => flatten(s.nodes)).filter((n) => n.kind !== "folder").map((n) => n.id);
    const next = ids[ids.indexOf(selectedId) + step];
    if (next) select(next);
  };
  const moves = useRef({ go, walkTo });
  moves.current = { go, walkTo };

  const addVideoLink = () => {
    const node: BinderNode = { id: `md-${Date.now()}`, kind: "media", title: t("media.videoUntitled"), url: "" };
    setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, node] } : s)));
    setSelectedId(node.id);
  };
  // Texts (RTF, Markdown, HTML, outlines, scripts) become notes in Materials; a script in a script project, scenes.
  const addTexts = async (files: File[]) => {
    const stamp = Date.now().toString(36);
    let n = 0;
    const notesIn: BinderNode[] = [];
    const scenesIn: BinderNode[] = [];
    const counts: Record<string, number> = {};
    const bad: string[] = [];
    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      let r: ReturnType<typeof importTextFile> = null;
      try {
        r = importTextFile(f.name, bytes, { script: projectKindRef.current === "screenplay", untitled: t("project.untitled"), newId: (prefix) => `${prefix}-${stamp}-${n++}` });
      } catch (e) {
        console.warn("[import]", f.name, e);
      }
      if (!r) {
        bad.push(f.name);
        continue;
      }
      Object.assign(docs.current, r.docs);
      for (const [id, html] of Object.entries(r.docs)) counts[id] = countWords(htmlToText(html));
      notesIn.push(...r.notes);
      scenesIn.push(...r.scenes);
    }
    if (bad.length) setSyncNote(t("webPage.unreadable", { count: bad.length, names: bad.join(", ") }));
    const first = [...scenesIn, ...flatten(notesIn)].find((x) => isText(x));
    if (!notesIn.length && !scenesIn.length) return;
    // Imported words don't count as written today.
    initialManuscriptWords.current += scenesIn.reduce((sum, s) => sum + (counts[s.id] ?? 0), 0);
    setWordCounts((w) => ({ ...w, ...counts }));
    setSections((secs) =>
      secs.map((s) => (s.id === "research" && notesIn.length ? { ...s, nodes: [...s.nodes, ...notesIn] } : s.id === "manuscript" && scenesIn.length ? { ...s, nodes: [...s.nodes, ...scenesIn] } : s)),
    );
    if (first) setPendingSelect(first.id);
  };
  const [webPage, setWebPage] = useState<string | null>(null);
  const addWebPage = (page: WebPage) => {
    const id = `rs-${Date.now().toString(36)}`;
    const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(new Date());
    docs.current[id] = `<p><a href="${escapeHtml(page.url)}">${escapeHtml(page.url)}</a></p><p><em>${escapeHtml(t("webPage.saved", { date }))}</em></p>${page.html}`;
    setWordCounts((w) => ({ ...w, [id]: countWords(htmlToText(page.html)) }));
    setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, { id, kind: "note", title: page.title }] } : s)));
    setPendingSelect(id);
    setWebPage(null);
  };
  const addMedia = (files: FileList) => {
    const texts = Array.from(files).filter((f) => isTextFile(f.name));
    if (texts.length) void addTexts(texts);
    const added: BinderNode[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/") || f.type === "application/pdf")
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
  // From Google Drive: the picked document goes through the same import dialog.
  const [google, setGoogle] = useState<"busy" | "failed" | null>(null);
  const importGoogle = async () => {
    setGoogle("busy");
    try {
      const { importFromGoogle } = await import("./connectors/google");
      const file = await importFromGoogle(i18n.language);
      setGoogle(null);
      if (file) setImportFile(file);
    } catch (e) {
      console.error(e);
      setGoogle("failed");
    }
  };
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
    arrived(imported);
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
  const [scrivReport, setScrivReport] = useState<ScrivReportState | null>(null);
  /** The last deletion, for a few seconds, so it can be undone. */
  const [undo, setUndo] = useState<{ title: string; said?: string; sections: Section[] } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), 10000);
    return () => window.clearTimeout(id);
  }, [undo]);

  // A page around the story: front pages go before the first chapter, back pages at the end.
  const addMatter = (matter: Matter) => {
    const id = `mt-${Date.now()}`;
    const node: BinderNode = { id, kind: "scene", matter, title: t(`matter.${matter}`) };
    const back = matter === "acknowledgements" || matter === "about";
    setSections((secs) =>
      secs.map((sec) => {
        if (sec.id !== "manuscript") return sec;
        const first = back ? undefined : sec.nodes.find((n) => !n.matter || matters.indexOf(n.matter) > matters.indexOf(matter));
        return { ...sec, nodes: insertNode(sec.nodes, node, first ? { before: first.id } : { end: true }) };
      }),
    );
    // The bare notice every copyright page opens with; the rest is the writer's.
    docs.current[id] = matter === "copyright" ? `<p>© ${new Date().getFullYear()} ${escapeHtml(settings.author)}</p>` : "";
    setPendingSelect(id);
  };
  const addNode = (kind: NewKind) => {
    if ((matters as string[]).includes(kind)) return addMatter(kind as Matter);
    addItem(kind as Exclude<NewKind, Matter>);
  };
  const addItem = (kind: Exclude<NewKind, Matter>) => {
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
    if (textKinds.includes(node.kind)) docs.current[id] = kind === "scene" && projectKind === "screenplay" ? blankScene(scriptStart) : "";
    setPendingSelect(id);
    setRenamingId(id);
  };

  const sectionOf = (id: string) => sections.find((s) => findNode(s.nodes, id))?.id;
  /** Opens something else when the open page went away. */
  const leaveIfGone = (next: Section[], removed: string[]) => {
    if (removed.includes(selectedId) || removed.includes(docIdRef.current)) {
      const first = next.filter((s) => s.id !== "trash").flatMap((sec) => flatten(sec.nodes)).find((n) => isText(n));
      if (first) setPendingSelect(first.id);
      else setSelectedId("");
    }
  };
  // Deleting moves to the trash, at the bottom of the binder: it can be restored or deleted for good.
  const trashNodes = (ids: string[]) => {
    const nodes = ids.map((id) => allNodes.find((n) => n.id === id)).filter((n) => !!n);
    if (!nodes.length) return;
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    setUndo({ title: nodes.length === 1 ? nodes[0].title : t("binder.picked", { count: nodes.length }), sections });
    const removed: string[] = [];
    let next = sections.some((s) => s.id === "trash") ? sections : [...sections, { id: "trash" as const, nodes: [] }];
    for (const node of nodes) {
      const from = next.find((s) => s.id !== "trash" && findNode(s.nodes, node.id));
      if (!from) continue;
      const parent = pathTo(from.nodes, node.id)?.at(-1)?.id;
      const r = removeNode(from.nodes, node.id);
      removed.push(...r.removed);
      next = next.map((s) =>
        s.id === from.id ? { ...s, nodes: r.nodes } : s.id === "trash" ? { ...s, nodes: [...s.nodes, { ...node, trashedFrom: from.id, ...(parent && { trashedIn: parent }) }] } : s,
      );
    }
    setSections(next);
    leaveIfGone(next, removed);
  };
  // The items in a new folder, in the place of the first one.
  const groupNodes = (ids: string[]) => {
    const id = `ch-${Date.now().toString(36)}`;
    const folder: BinderNode = { id, kind: "folder", title: t("binder.newGroup"), children: [] };
    setSections((secs) =>
      secs.map((s) => {
        if (!findNode(s.nodes, ids[0])) return s;
        let nodes = insertNode(s.nodes, folder, { before: ids[0] });
        for (const x of ids) nodes = relocate(nodes, x, { inside: id });
        return { ...s, nodes };
      }),
    );
    setRenamingId(id);
  };
  const restoreNode = (id: string) =>
    setSections((secs) => {
      const node = findNode(secs.find((s) => s.id === "trash")?.nodes ?? [], id);
      if (!node) return secs;
      const { trashedFrom, trashedIn, ...back } = node;
      // Something inside a trashed folder goes back to the section its folder came from.
      const root = pathTo(secs.find((s) => s.id === "trash")!.nodes, id)?.[0];
      const to = trashedFrom ?? root?.trashedFrom ?? "research";
      return secs.map((s) =>
        s.id === "trash"
          ? { ...s, nodes: removeNode(s.nodes, id).nodes }
          : s.id === to
            ? { ...s, nodes: insertNode(s.nodes, back, trashedIn && findNode(s.nodes, trashedIn) ? { inside: trashedIn } : { end: true }) }
            : s,
      );
    });
  const emptyTrash = () => {
    setUndo({ title: t("binder.trash"), sections });
    setSections((secs) => secs.map((s) => (s.id === "trash" ? { ...s, nodes: [] } : s)));
  };
  const newId = (old: string) => `${old.split("-")[0]}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const duplicateNode = (id: string) => {
    const from = sectionOf(id);
    const node = from && findNode(sections.find((s) => s.id === from)!.nodes, id);
    if (!from || !node) return;
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const added = from === "manuscript" ? folderWords(node) : 0;
    arrived(added);
    const { node: copy, ids } = copyNode({ ...node, title: t("binder.edit.copyTitle", { title: node.title }) }, newId);
    for (const [old, fresh] of ids) {
      if (docs.current[old] !== undefined) docs.current[fresh] = docs.current[old];
      if (notes[old]) setNotes((n) => ({ ...n, [fresh]: n[old] }));
      setWordCounts((w) => (w[old] !== undefined ? { ...w, [fresh]: w[old] } : w));
    }
    setSections((secs) => secs.map((s) => (s.id === from ? { ...s, nodes: insertNode(s.nodes, copy, { after: id }) } : s)));
  };
  // The scene open in the editor, cut in two at the cursor: the second half becomes the next scene.
  const splitScene = (id: string) => {
    if (!editor || docIdRef.current !== id) return;
    const node = allNodes.find((n) => n.id === id);
    if (!node) return;
    const { doc } = editor.state;
    // At the start or end of a paragraph the cut goes between paragraphs, so no empty one is left behind.
    const $pos = editor.state.selection.$from;
    const pos =
      $pos.depth > 0 && $pos.parentOffset === 0 ? $pos.before() : $pos.depth > 0 && $pos.parentOffset === $pos.parent.content.size ? $pos.after() : $pos.pos;
    const before = getHTMLFromFragment(doc.cut(0, pos).content, editor.schema);
    const after = getHTMLFromFragment(doc.cut(pos).content, editor.schema);
    const fresh = newId(id);
    docs.current[fresh] = after;
    editor.commands.setContent(before);
    docs.current[id] = before;
    setWordCounts((w) => ({ ...w, [id]: countWords(htmlToText(before)), [fresh]: countWords(htmlToText(after)) }));
    const second: BinderNode = { id: fresh, kind: "scene", title: t("binder.edit.splitTitle", { title: node.title }), ...(node.status && { status: node.status }), ...(node.label && { label: node.label }) };
    setSections((secs) => secs.map((s) => (findNode(s.nodes, id) ? { ...s, nodes: insertNode(s.nodes, second, { after: id }) } : s)));
    setRenamingId(fresh);
  };
  const mergeable = (id: string) => {
    const sec = sections.find((s) => findNode(s.nodes, id));
    const next = sec && nextSibling(sec.nodes, id);
    return next && next.kind === "scene" ? next : undefined;
  };
  // A scene and the next one become one: the text and the notebook follow each other.
  const mergeNext = (id: string) => {
    const next = mergeable(id);
    if (!next) return;
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const html = (docs.current[id] ?? "") + (docs.current[next.id] ?? "");
    docs.current[id] = html;
    if (docIdRef.current === id) editor?.commands.setContent(html);
    if (notes[next.id]) setNotes((n) => ({ ...n, [id]: [n[id], n[next.id]].filter(Boolean).join("\n\n"), [next.id]: "" }));
    setWordCounts((w) => ({ ...w, [id]: countWords(htmlToText(html)) }));
    const next2 = sections.map((s) => ({ ...s, nodes: removeNode(s.nodes, next.id).nodes }));
    setSections(next2);
    leaveIfGone(next2, [next.id]);
  };
  /** Words that came in without being written today: an import, a copy. */
  const arrived = (n: number) => {
    initialManuscriptWords.current += n;
    setSettings((st) => (st.history ? { ...st, history: shiftDay(st.history, dayOf(new Date()), n) } : st));
  };
  const newLabel = (name: string) => {
    const id = `label-${Date.now().toString(36)}`;
    const color = LIST_COLORS[(settings.labels?.length ?? 0) % LIST_COLORS.length];
    changeSettings({ labels: [...(settings.labels ?? []), { id, name, color }] });
    return id;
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
    onDelete: trashNodes,
    onMove: (id: string, by: -1 | 1) => setSections((secs) => secs.map((sec) => ({ ...sec, nodes: moveNode(sec.nodes, id, by) }))),
    canMove: (id: string, by: -1 | 1) => sections.some((sec) => canMove(sec.nodes, id, by)),
    onDrop: (ids: string[], target: string, where: "before" | "after" | "inside") =>
      setSections((secs) =>
        secs.map((s) => {
          if (ids.includes(target) || !findNode(s.nodes, target)) return s;
          let nodes = s.nodes;
          let last = target;
          for (const id of ids) {
            if (!findNode(nodes, id)) continue;
            // Several items keep their order: the first goes to the place, each next one after it.
            nodes = relocate(nodes, id, last !== target ? { after: last } : where === "before" ? { before: target } : where === "after" ? { after: target } : { inside: target });
            last = id;
          }
          return { ...s, nodes };
        }),
      ),
    onGroup: groupNodes,
    onReference: setReferenceId,
    onFolderText: projectKind === "screenplay" ? undefined : openFolderText,
    onUngroup: (id: string) => {
      if (editor) docs.current[docIdRef.current] = editor.getHTML();
      setUndo({ title: "", said: t("binder.edit.ungrouped", { title: allNodes.find((n) => n.id === id)?.title ?? "" }), sections });
      setSections((secs) => secs.map((s) => ({ ...s, nodes: ungroup(s.nodes, id, hasWords(docs.current[id])) })));
      if (selectedId === id && !hasWords(docs.current[id])) select(docIdRef.current === id ? (manuscriptIds.find((x) => x !== id) ?? "") : docIdRef.current);
    },
    onSort: (at: { folder: string } | { section: SectionId }, by: SortKey) => {
      const place = (list: { id: string }[], id?: string) => ((i) => (i < 0 ? list.length : i))(list.findIndex((x) => x.id === id));
      const compare = (a: BinderNode, b: BinderNode) =>
        by === "title"
          ? a.title.localeCompare(b.title, i18n.language, { numeric: true })
          : by === "when"
            ? (a.when ?? "9999").localeCompare(b.when ?? "9999")
            : by === "status"
              ? place(lists.statuses, a.status) - place(lists.statuses, b.status)
              : place(lists.labels, a.label) - place(lists.labels, b.label);
      setUndo({ title: "", said: t("binder.sort.undo"), sections });
      setSections((secs) =>
        secs.map((s) => ("section" in at ? (s.id === at.section ? { ...s, nodes: sortChildren(s.nodes, null, compare) } : s) : { ...s, nodes: sortChildren(s.nodes, at.folder, compare) })),
      );
    },
    onBeside: openBeside,
    onTab: (id: string) => setDocTabs((list) => [...new Set([...(list.length || isCanvas(selectedId) ? list : [selectedId]), id])]),
    onDuplicate: duplicateNode,
    onSplit: splitScene,
    canSplit: (id: string) => id === docIdRef.current && view === "text" && !!editor,
    onMergeNext: mergeNext,
    canMergeNext: (id: string) => !!mergeable(id),
    onPatch: (ids: string[], patch: Partial<BinderNode>) =>
      setSections((secs) => secs.map((s) => ({ ...s, nodes: ids.reduce((nodes, id) => updateNode(nodes, id, patch), s.nodes) }))),
    onNewLabel: newLabel,
    onRestore: restoreNode,
    onDeleteForever: deleteNode,
    onEmptyTrash: emptyTrash,
    onCopyTo: (ids: string[]) => void copyToOther(ids),
    onAddOutside: () => void addOutside(),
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
        ...(settings.scriptFormat && { scriptFormat: settings.scriptFormat }),
        ...(settings.scriptTone && { scriptTone: settings.scriptTone }),
        ...(settings.ownScripts?.length && { ownScripts: settings.ownScripts }),
        ...(settings.ownScript && { ownScript: settings.ownScript }),
        ...(settings.references && { references: settings.references }),
        ...(settings.mapArea && atlasTiles && { mapArea: settings.mapArea }),
        ...(settings.styles && { styles: settings.styles }),
        ...(settings.statuses && { statuses: settings.statuses }),
        ...(settings.fields?.length && { fields: settings.fields }),
        ...(settings.house && { house: settings.house }),
        ...(settings.goals && { goals: settings.goals }),
        ...(settings.history?.length && { history: settings.history }),
        ...(settings.outline && { outline: settings.outline }),
        ...(settings.labels?.length && { labels: settings.labels }),
        ...(settings.keywords?.length && { keywords: settings.keywords }),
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

  /** Saves the open project; false when writing failed. */
  const save = async (): Promise<boolean> => {
    if (!folder.current) return true;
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
            if (c.nodeId) next[c.nodeId] = [...(next[c.nodeId] ?? []), { id: `v-${Date.now().toString(36)}-${k}`, at, label: t("sync.theirs"), html: conflictHtml(c, settings.scriptFormat) }];
          });
          return next;
        });
        setSyncNote(t("sync.conflicts", { count: conflicts.length }));
      }
      setSaveStatus("saved");
      return true;
    } catch {
      setSaveStatus("error");
      return false;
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
  }, [edits, sections, postits, timeline, notes, highlights, storyboards, versions, aiLog, submissions, settings.storyYear, settings.dailyGoal, settings.dictionary, settings.tics, settings.advisorReadsProject, settings.drawer, settings.manuscriptLanguage, settings.printLayout, settings.epubLayout, settings.cover, settings.publish, settings.production, settings.scriptFormat, settings.scriptTone, settings.ownScripts, settings.ownScript, settings.references, settings.mapArea, settings.styles, settings.statuses, settings.labels, settings.keywords, settings.fields, settings.house, settings.goals, settings.history, settings.outline, atlasTiles, projectTitle]);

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
    if ((data.kind !== "screenplay" || (data.settings.scriptFormat ?? "film") !== "film") && !keep) setSceneView("script");
    setProjectTitle(data.title);
    setSettings((s) => ({ ...s, printLayout: undefined, epubLayout: undefined, cover: undefined, publish: undefined, production: undefined, scriptFormat: undefined, scriptTone: undefined, ownScripts: undefined, ownScript: undefined, references: undefined, mapArea: undefined, styles: undefined, labels: undefined, keywords: undefined, statuses: undefined, fields: undefined, house: undefined, goals: undefined, history: undefined, outline: undefined, tics: "", advisorReadsProject: false, drawer: undefined, ...data.settings }));
    const counts = Object.fromEntries(Object.entries(data.docs).map(([id, html]) => [id, countWords(htmlToText(html))]));
    setWordCounts(counts);
    const scenes = data.sections.find((s) => s.id === "manuscript")?.nodes ?? [];
    const sceneIds = flatten(scenes).filter((n) => n.kind === "scene" && !n.matter).map((n) => n.id);
    const folderIds = flatten(scenes).filter((n) => n.kind === "folder").map((n) => n.id);
    initialManuscriptWords.current = [...sceneIds, ...folderIds].reduce((sum, id) => sum + (counts[id] ?? 0), 0);
    if (!keep) {
      setFolderPage(null);
      setBesideId(null);
      setDocTabs([]);
    }
    const all = flatten(data.sections.flatMap((s) => s.nodes));
    const stay = keep && all.some((n) => n.id === docIdRef.current) ? docIdRef.current : null;
    const first = stay ?? sceneIds[0] ?? all[0]?.id ?? "";
    const { from, to } = editor?.state.selection ?? { from: 0, to: 0 };
    docIdRef.current = first;
    if (editor) openDocument(editor, docs.current[first] ?? "");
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

  /** The open project with every media file, also those already on disk. */
  const collectWhole = async (only?: Set<string>) => {
    const p = await collect();
    for (const n of allNodes) if (n.kind === "media" && n.src && !p.media[n.id] && (!only || only.has(n.id))) p.media[n.id] = await (await fetch(n.src)).blob();
    return p;
  };
  // A new project with the shape of a template. The open one is left as it is.
  const createFromTemplate = async (tpl: Template, title: string) => {
    const handle = await createProjectFolder(title);
    const fresh = fromTemplate(tpl, title, { storyYear: new Date().getFullYear(), dailyGoal: settings.dailyGoal, ...(defaultHouse() && { house: defaultHouse() }), manuscriptLanguage: settings.manuscriptLanguage, dictionary: "" }, t("project.firstScene"));
    if (fresh.kind === "screenplay") {
      const own = ownIn(fresh.settings);
      for (const n of flatten(fresh.sections[0].nodes)) if (n.kind === "scene") fresh.docs[n.id] ??= blankScene(own ? ownFlow(own) : fresh.settings.scriptFormat);
    }
    folder.current = handle;
    setFolderKey((k) => k + 1);
    saveState.current = newSaveState();
    applyProject(fresh);
    await rememberProject(handle);
    await saveProject(handle, fresh, saveState.current);
    setSaveStatus("saved");
  };
  const templateOf = async (name: string, parts: TemplateParts) => makeTemplate(parts.sheets ? await collectWhole() : await collect(), name, parts);

  /** Copies items into another project, chosen by the writer; what happened is said in the status bar. */
  const copyToOther = async (ids: string[]) => {
    try {
      const target = await pickProjectFolder();
      const wanted = new Set(flatten(pickItems(sections, ids).flatMap((s) => s.nodes)).map((n) => n.id));
      setSyncNote(t("copyTo.busy"));
      const here = folder.current;
      const same = (h: FileSystemDirectoryHandle) => !!here && (isDesktop() ? pathOf(h) === pathOf(here) : h.isSameEntry(here));
      const done = await copyToProject(target, await collectWhole(wanted), ids, same, defaultStyles((k) => t(`styles.defaults.${k}`)));
      setSyncNote(t("copyTo.done", done));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(e);
      setSyncNote(t(e instanceof CopyError ? `copyTo.${e.why === "open" ? "isOpen" : e.why}` : e instanceof NotAProjectError ? "copyTo.notProject" : "copyTo.failed"));
    }
  };
  /** An item in Materials that links to a file left where it is. */
  const addOutside = async () => {
    const id = `md-${Date.now()}`;
    try {
      const file = await pickOutside(id);
      if (!file) return;
      setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, { id, kind: "media", title: file.name.replace(/\.[^.]+$/, "") || file.name, outside: file }] } : s)));
      setSelectedId(id);
    } catch (e) {
      console.error(e);
      setSyncNote(t("outside.said.failed"));
    }
  };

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
    create: async (title: string, kind: ProjectKind, script?: ScriptKind) => {
      const handle = await createProjectFolder(title);
      folder.current = handle;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      const sceneId = `sc-${Date.now()}`;
      // A monologue starts with a guide in Materials: questions to answer, never lines to use.
      const guide = script?.tone ? scriptGuide(script.tone, i18n.language) : undefined;
      const guideId = `nt-${Date.now()}`;
      const empty: ProjectData = {
        title,
        kind,
        settings: { storyYear: new Date().getFullYear(), dailyGoal: settings.dailyGoal, ...(defaultHouse() && { house: defaultHouse() }), manuscriptLanguage: settings.manuscriptLanguage, dictionary: "", ...(script && script.format !== "film" && { scriptFormat: script.format }), ...(script?.tone && { scriptTone: script.tone }) },
        sections: [
          { id: "manuscript", nodes: [{ id: sceneId, kind: "scene", title: t("project.firstScene"), status: "todo" }] },
          { id: "research", nodes: guide ? [{ id: guideId, kind: "note", title: guide.title }] : [] },
          { id: "characters", nodes: [] },
          { id: "places", nodes: [] },
          { id: "maps", nodes: [] },
          { id: "drawings", nodes: [] },
        ],
        docs: { [sceneId]: kind === "screenplay" ? blankScene(script?.format) : "", ...(guide && { [guideId]: guide.html }) },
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
    // A Scrivener project becomes a new `.non` next to where the writer chooses; the .scriv is only read.
    fromScrivener: async () => {
      const files = await pickScrivener(t("scrivener.pick"));
      if (!files) return;
      let result: Awaited<ReturnType<typeof importScrivener>>;
      try {
        result = await importScrivener(files);
      } catch (e) {
        if (e instanceof NotAScrivenerProjectError) return setScrivReport({ error: true });
        throw e;
      }
      const handle = await createProjectFolder(result.project.title);
      folder.current = handle;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      applyProject(result.project);
      await rememberProject(handle);
      await saveProject(handle, result.project, saveState.current);
      setSaveStatus("saved");
      setScrivReport({ title: result.project.title, report: result.report });
    },
    // The two samples live in memory only, to see the difference between a novel and a screenplay.
    sample: (kind: ProjectKind, script: ScriptFormat = "film") => {
      const other = kind === "screenplay" ? scriptSamples[script] : undefined;
      folder.current = null;
      setFolderKey((k) => k + 1);
      saveState.current = newSaveState();
      setSaveStatus("sample");
      applyProject(
        {
          title: other?.title ?? sampleTitle,
          kind,
          settings: { storyYear: 1923, dailyGoal: settings.dailyGoal, manuscriptLanguage: "it", dictionary: settings.dictionary, ...other?.settings },
          sections: other?.sections ?? (kind === "screenplay" ? screenplaySections : initialSections),
          docs: other?.docs ?? (kind === "screenplay" ? screenplayAllDocs : initialDocs),
          notes: initialNotes,
          postits: initialPostits,
          timeline: kind === "screenplay" ? emptyTimeline() : sampleTimeline,
          drawings: {},
          conceptMaps: initialConceptMaps,
          highlights: {},
          storyboards: kind === "screenplay" && !other ? sampleStoryboards : {},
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
  const node: BinderNode | undefined =
    selectedId === DRAFT
      ? { id: DRAFT, kind: "folder", title: t("binder.manuscript"), children: sections.find((s) => s.id === "manuscript")!.nodes }
      : allNodes.find((n) => n.id === selectedId);
  const docNode = allNodes.find((n) => n.id === docIdRef.current);
  const isScript = projectKind === "screenplay" && docNode?.kind === "scene";
  const scriptFormat: ScriptFormat = settings.scriptFormat ?? "film";
  const shots = storyboards[docIdRef.current] ?? [];
  charactersRef.current = flatten(sections.find((s) => s.id === "characters")?.nodes ?? [])
    .filter((n) => n.kind === "character")
    .map((n) => n.title.split(/\s+/)[0].toUpperCase());
  // A second scene heading opens a new scene right after the current one in the binder.
  const splitInto = (current: string, html: string, heading: string) => {
    const id = `sc-${Date.now()}`;
    const insertAfter = (nodes: BinderNode[]): BinderNode[] =>
      nodes.flatMap((n) =>
        n.id === current
          ? [n, { id, kind: "scene" as const, title: heading.toUpperCase() || t("project.firstScene"), status: "todo" as const }]
          : n.children
            ? [{ ...n, children: insertAfter(n.children) }]
            : [n],
      );
    docs.current[id] = html;
    headingRef.current[id] = heading;
    setWordCounts((w) => ({ ...w, [id]: countWords(htmlToText(html)) }));
    setSections((secs) => secs.map((s) => ({ ...s, nodes: insertAfter(s.nodes) })));
    return id;
  };
  splitRef.current = (html, heading) => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    const id = splitInto(docIdRef.current, html, heading);
    docIdRef.current = id;
    setSelectedId(id);
    if (editor) openDocument(editor, html);
    requestAnimationFrame(() => editor?.commands.focus("end"));
  };
  const scriptPages = (ids: string[]) => ids.reduce((n, id) => n + estimatePages(docs.current[id] ?? ""), 0);
  /** How long the script is, in its own measure: pages for film and stage, spoken minutes, comic pages and panels. */
  const scriptLength = (ids: string[], whole: boolean) => {
    if (scriptFormat === "monologue" || scriptFormat === "radio") {
      const seconds = Math.round(ids.reduce((n, id) => n + spokenMinutes(docs.current[id] ?? ""), 0) * 60);
      const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      return t(whole ? "screenplay.spokenTotal" : "screenplay.spoken", { time });
    }
    if (scriptFormat === "comic") {
      const panels = t("screenplay.panels", { count: ids.reduce((n, id) => n + panelCount(docs.current[id] ?? ""), 0) });
      return whole ? t("screenplay.comicTotal", { count: ids.length, panels }) : panels;
    }
    return whole
      ? t("screenplay.total", { count: Math.max(1, Math.round(scriptPages(ids))) })
      : t("screenplay.length", { pages: nf.format(Math.round(scriptPages(ids) * 10) / 10) });
  };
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
    for (const n of added) docs.current[n.id] = projectKind === "screenplay" ? blankScene(scriptStart) : "";
    const insert = (list: BinderNode[]): BinderNode[] => {
      const i = list.findIndex((n) => n.id === w.from);
      if (i >= 0) return [...list.slice(0, i + 1), ...added, ...list.slice(i + 1)];
      return list.map((n) => (n.children ? { ...n, children: insert(n.children) } : n));
    };
    setSections((secs) => secs.map((s) => (s.id === "manuscript" ? { ...s, nodes: insert(s.nodes) } : s)));
    markDirty();
  };
  const places = flatten(sections.find((s) => s.id === "places")!.nodes).filter((n) => n.kind === "place");
  const relatable = sections.filter((s) => s.id !== "trash").flatMap((s) => flatten(s.nodes)).filter((n) => n.kind !== "folder" && !(n.kind === "media" && !n.src && !n.url && !n.outside));
  const patchNode = (id: string, patch: Partial<BinderNode>) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, patch) })));
  const movePlace = (id: string, lat: number, lng: number) =>
    setSections((secs) => secs.map((s) => ({ ...s, nodes: updateNode(s.nodes, id, { lat, lng }) })));
  const view: "text" | "board" | "drawing" | "media" | "atlas" | "map" | "timeline" | "book" = selectedId === BOOK
    ? "book"
    : selectedId === ATLAS
    ? "atlas"
    : selectedId === MAPS
    ? "map"
    : selectedId === TIMELINE
    ? "timeline"
    : !node || isText(node) || folderPage === selectedId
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
  const storyboardOn = view === "text" && isScript && scriptFormat === "film" && sceneView === "storyboard";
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
  const views = [
    {
      id: "page",
      icon: FileText,
      active: view === "text" && !storyboardOn,
      go: () => {
        setSceneView("script");
        if (docNode?.kind === "folder") openFolderText(docNode.id);
        else select(docIdRef.current);
      },
    },
    // Only films have shots: the storyboard follows the scene you are writing.
    ...(projectKind === "screenplay" && scriptFormat === "film"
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
        // The folder of the scene being written; else the whole manuscript, which always has a board.
        setFolderPage(null);
        setSelectedId(docNode?.kind === "folder" ? docNode.id : (parentFolder(docIdRef.current) ?? DRAFT));
      },
    },
    { id: "timeline", icon: GanttChart, active: view === "timeline", go: () => setSelectedId(TIMELINE) },
    { id: "maps", icon: Network, active: view === "map", go: () => {
        // The last map seen, else the first of the project: the one remembered may be of another project, or gone.
        const maps = sections.filter((x) => x.id !== "trash").flatMap((x) => flatten(x.nodes)).filter((n) => n.kind === "map");
        setSelectedId((maps.find((n) => n.id === lastMap.current) ?? maps[0])?.id ?? MAPS);
      } },
    { id: "places", icon: MapPin, active: view === "atlas", go: () => setSelectedId(ATLAS) },
    { id: "book", icon: BookOpen, active: view === "book", go: () => setSelectedId(BOOK) },
  ];
  const folderWords = (n?: BinderNode): number =>
    !n ? 0 : n.kind === "folder" ? (n.children ?? []).reduce((s, c) => s + folderWords(c), wordCounts[n.id] ?? 0) : (wordCounts[n.id] ?? 0);
  const tabs: Tab[] = mode === "revision" ? ["info", "notes", "comments", "versions", "research", "advisor", "proof"] : ["info", "notes", "comments", "versions"];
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
      (kind === "house" ? p.kind === "house" : kind === "spelling" ? p.kind === "spelling" : kind === "proof" ? p.replacement !== undefined && p.kind !== "spelling" && p.kind !== "house" : kind === "anachronism" ? p.kind === "anachronism" : ["echo", "adverb", "tic"].includes(p.kind));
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
    if (kind === "house") {
      if (!settings.house) return setChecks({ busy: null, error: { kind, message: "no-house" } });
      // What the writer already chose to leave as it is stays so: same words, same surroundings.
      const around = (at: number, length: number) => text.slice(Math.max(0, at - 20), at + length + 20);
      const left = new Set(proofsRef.current.filter((p) => p.sceneId === sceneId && p.kind === "house" && ["kept", "seen"].includes(proofStates[p.id] ?? "")).map((p) => p.context));
      const stamp = Date.now().toString(36);
      keep(
        checkHouse(text, settings.house)
          .filter((f) => !left.has(around(f.start, f.end - f.start)))
          .map((f, i) => ({
            id: `hs-${stamp}-${i}`,
            sceneId,
            kind: "house" as const,
            original: text.slice(f.start, f.end),
            at: f.start,
            context: around(f.start, f.end - f.start),
            ...(f.replacement !== undefined && { replacement: f.replacement }),
            note: f.note || t(`house.reasons.${f.reason}`),
            by: "nonpaper",
          })),
      );
      return;
    }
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
  // With "by itself" on, the house style is checked whenever a text is opened in revision.
  const runCheckRef = useRef(runCheck);
  runCheckRef.current = runCheck;
  const autoHouse = !!settings.house?.auto && mode === "revision" && view === "text";
  useEffect(() => {
    if (!autoHouse) return;
    const id = window.setTimeout(() => void runCheckRef.current("house"), 600);
    return () => window.clearTimeout(id);
  }, [autoHouse, selectedId, folderKey]);
  const acceptHouse = () => {
    for (const p of sceneProofs) if (p.kind === "house" && p.replacement !== undefined && (proofStates[p.id] ?? "open") === "open") handleAccept(p);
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

  const searchDocs = (): SearchDoc[] => {
    if (editor) docs.current[docIdRef.current] = editor.getHTML();
    return sections
      .filter((s) => s.id !== "trash")
      .flatMap((s) => flatten(s.nodes))
      .map((n) => ({ id: n.id, title: n.title, html: isText(n) ? (docs.current[n.id] ?? "") : "", synopsis: n.synopsis, notes: notes[n.id], status: n.status, label: n.label, keywords: n.keywords }));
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
          out.push({ id: n.id, title: n.title, level: 0, ...(docs.current[n.id] && { html: docs.current[n.id] }) });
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
    const chapters = chaptersOf(sections.find((s) => s.id === "manuscript")?.nodes ?? [], docs.current, settings.printLayout?.sections);
    const named = (list: { id: string; name: string }[]) => Object.fromEntries(list.map((i) => [i.id, i.name || t(`status.${i.id}`, { defaultValue: i.id })]));
    return {
      title: projectTitle,
      author: settings.author,
      language: settings.manuscriptLanguage,
      kind: projectKind,
      scriptFormat: settings.scriptFormat,
      ownScript: projectKind === "screenplay" ? ownScript : undefined,
      chapters,
      storyboards,
      words: manuscriptWords,
      styles: typeStyles,
      replacements: settings.printLayout?.replacements,
      sections: settings.printLayout?.sections,
      nodes: sections.find((s) => s.id === "manuscript")?.nodes ?? [],
      names: { statuses: named(settings.statuses ?? defaultStatuses), labels: named(settings.labels ?? []), keywords: named(settings.keywords ?? []), fields: settings.fields },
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
  const bookFile = async (kind: FileKind, store?: Store): Promise<Uint8Array> => {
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
      const { coverGeometry, validIngramSpine } = await import("./cover/spec");
      const platform = store && store !== "ebook" ? store : design.platform;
      if (platform === "ingram" && !validIngramSpine(design.ingramSpine)) throw new Error("An IngramSpark cover needs a measured spine width");
      const book = await bookPages();
      return printCoverPdf({ ...design, platform }, text, coverGeometry({ platform, trim: book.trim, pages: book.pages, paper: design.paper, ingramSpine: design.ingramSpine }), {
        cmyk: platform === "ingram",
      });
    }
    const layout = settings.printLayout ?? presets[settings.manuscriptLanguage === "it" ? "cartella" : "shunn"];
    const { manuscriptPdf } = await import("./export/manuscriptPdf");
    return manuscriptPdf(src, layout, {
      contents: t("export.labels.contents", { lng }),
      by: t("export.labels.by", { lng }),
      aboutWords: (n) => t("export.labels.aboutWords", { n: nf.format(n), lng }),
      charsAndCartelle: (chars, c) => t("export.labels.charsAndCartelle", { chars: nf.format(chars), count: c, lng }),
    });
  };
  // The day's count survives closing the project; at midnight a new day starts from the words there are.
  const countedDay = useRef(dayOf(new Date()));
  const timer = useSessionTimer(manuscriptWords);
  const countedWords = useRef(manuscriptWords);
  const today = dayOf(new Date());
  useEffect(() => {
    const now = dayOf(new Date());
    if (countedDay.current !== now) {
      countedDay.current = now;
      initialManuscriptWords.current = countedWords.current;
    }
    countedWords.current = manuscriptWords;
    setSettings((s) => {
      const history = recordDay(s.history ?? [], now, initialManuscriptWords.current, manuscriptWords);
      return history === s.history || (!s.history && !history.length) ? s : { ...s, history };
    });
  }, [manuscriptWords]);
  const pieceChars = settings.house?.maxChars ? htmlToLines(withoutAnnotations(docs.current[docIdRef.current] ?? "")).replace(/\n/g, "").length : 0;
  const written = writtenOn(settings.history ?? [], today);
  const lists = useMemo(
    () => ({ statuses: settings.statuses ?? defaultStatuses, labels: settings.labels ?? [], keywords: settings.keywords ?? [], fields: settings.fields ?? [] }),
    [settings.statuses, settings.labels, settings.keywords, settings.fields],
  );
  const card = view === "text" ? docNode : allNodes.find((n) => n.id === selectedId);
  const cardInBook = !!card && sections.some((s) => s.id === "manuscript" && findNode(s.nodes, card.id));
  const openLists = () => {
    setSettingsSection("lists");
    setSettingsOpen(true);
  };
  const reference = referenceId ? allNodes.find((n) => n.id === referenceId) : undefined;
  /** A document to read outside the editor: safe, without notes to self and proof marks. */
  const readable = (id: string) => safeHtml(withoutAnnotations(id === docIdRef.current && editor ? editor.getHTML() : (docs.current[id] ?? "")));
  const onPage = view === "text" && !storyboardOn && !galley && !(drawerClosed && docNode?.kind === "scene");
  const composeNow = composing && onPage && !!editor;
  // Leaving the page leaves composition mode.
  useEffect(() => {
    if (composing && !onPage) setComposing(false);
  }, [composing, onPage]);
  const openProofs = sceneProofs.filter((p) => proofStates[p.id] === "open").length;
  const nf = new Intl.NumberFormat(i18n.language);

  // The notebook page on the side: the open item's, or the view's own (Places and Timeline have no item).
  const notePage = node
    ? { id: node.id, title: node.title }
    : view === "atlas" || view === "timeline"
      ? { id: selectedId, title: t(view === "atlas" ? "views.places" : "views.timeline") }
      : undefined;
  const showPanel = panelOpen && !composeNow && view !== "drawing" && view !== "map" && view !== "book" && !galley;
  const showBinder = binderOpen && !composeNow;
  const besideNode = besideId ? sections.filter((s) => s.id !== "trash").flatMap((s) => flatten(s.nodes)).find((n) => n.id === besideId) : undefined;
  const beside = besideNode && view === "text" && !composeNow && !galley && !storyboardOn ? besideNode : undefined;
  // Over the page, one at a time: on a small screen, opening one closes the other.
  const toggleBinder = () => {
    if (narrow && !binderOpen) setPanelOpen(false);
    setBinderOpen(!binderOpen);
  };
  const togglePanel = () => {
    if (narrow && !panelOpen) setBinderOpen(false);
    setPanelOpen(!panelOpen);
  };
  const columns = [showBinder && !narrow ? "264px" : null, "minmax(0,1fr)", beside && !narrow ? "minmax(0,1fr)" : null, showPanel && !tight ? (mode === "revision" ? "420px" : "300px") : null]
    .filter(Boolean)
    .join(" ");

  return (
    <ListsProvider value={lists}>
    <div className={`grid h-dvh ${composeNow ? "composing grid-rows-[0_minmax(0,1fr)_0]" : narrow ? "grid-rows-[88px_minmax(0,1fr)_32px]" : "grid-rows-[48px_minmax(0,1fr)_32px]"} overflow-hidden mode-${mode}`}>
      <style>{`.mode-revision .proof[data-proof-id="${activeProof ?? ""}"]{background:var(--color-red-wash)}`}</style>

      {/* Top bar */}
      <header inert={composeNow} className={`${composeNow ? "invisible overflow-hidden " : ""}@container flex min-w-0 items-center border-b border-rule px-3 whitespace-nowrap ${narrow ? "flex-wrap content-center gap-x-1 gap-y-1.5" : "gap-3"}`}>
        <button
          type="button"
          onClick={toggleBinder}
          aria-pressed={binderOpen}
          title={t("app.toggleBinder")}
          aria-label={t("app.toggleBinder")}
          className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
        >
          <PanelLeft size={17} />
        </button>
        {!narrow && <Logo className="text-[21px]" />}
        {!narrow && <span className="h-4 w-px bg-rule" aria-hidden />}
        <div className={narrow ? "min-w-0 flex-1" : "contents"}>
        <ProjectMenu
          title={projectTitle}
          isSample={isSample}
          kind={projectKind}
          onExport={() => setExportOpen(true)}
          onTemplates={setTemplates}
          onTools={() => setToolTab("synonyms")}
          reopenName={reopen?.name}
          onRename={setProjectTitle}
          actions={projectActions}
          notAProject={(e) => e instanceof NotAProjectError}
        />
        </div>

        {/* Labels never wrap: when the header is short of room the views keep only their icons (the one
            in use keeps its name), so the bar stays one line high and every button stays clickable. */}
        <nav aria-label={t("views.label")} className={`flex shrink-0 rounded-lg bg-desk-deep p-0.5 ${narrow ? "order-3" : "ml-auto"}`}>
          {views.map(({ id, icon: Icon, active, go }) => (
            <button
              key={id}
              type="button"
              onClick={go}
              aria-current={active ? "page" : undefined}
              title={t(`views.${id}`)}
              aria-label={t(`views.${id}`)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
                active ? "bg-paper font-medium shadow-[0_1px_2px_rgba(31,38,34,0.12)]" : "text-graphite hover:text-ink"
              }`}
            >
              <Icon size={14} aria-hidden />
              <span className={narrow ? "sr-only" : active ? "" : "hidden @[83rem]:inline"}>{t(`views.${id}`)}</span>
            </button>
          ))}
        </nav>

        {/* On a small screen: the project and its panels on the first line, the views and the mode on the second. */}
        {narrow && <span className="order-2 w-full" aria-hidden />}
        <div className={narrow ? "contents" : "ml-auto flex shrink-0 items-center gap-3"}>
          <div
            role="radiogroup"
            aria-label={t("mode.label")}
            title={t("mode.hint")}
            className={`flex rounded-lg bg-desk-deep p-0.5 ${narrow ? "order-3 ml-auto" : ""}`}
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
                  title={t(`mode.${m}`)}
                  aria-label={t(`mode.${m}`)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
                    on ? "bg-paper font-medium shadow-[0_1px_2px_rgba(31,38,34,0.12)]" : "text-graphite hover:text-ink"
                  }`}
                >
                  <Icon size={14} aria-hidden />
                  <span className={narrow ? "sr-only" : on ? "" : "hidden @[64rem]:inline"}>{t(`mode.${m}`)}</span>
                  {m === "revision" && openProofs > 0 && !on && (
                    <span className="size-1.5 rounded-full bg-pencil-red" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
          {!narrow && (
            <>
          <button
            type="button"
            onClick={() => setComposing(true)}
            disabled={!onPage}
            title={t("composition.enter") + hint("compose")}
            aria-label={t("composition.enter")}
            className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-35"
          >
            <Maximize2 size={15} aria-hidden />
          </button>
          <LayoutsMenu
            current={() => ({ binder: binderOpen, panel: panelOpen, tab, mode, board: boardMode, beside: !!besideId })}
            onApply={(l) => {
              setBinderOpen(l.binder);
              setPanelOpen(l.panel);
              if (l.mode === "writing" || l.mode === "revision") setMode(l.mode);
              setTab(l.tab as Tab);
              if ((boardModes as readonly string[]).includes(l.board)) setBoardMode(l.board as BoardMode);
              const next = manuscriptIds.find((id) => id !== docIdRef.current);
              setBesideId((b) => (l.beside ? (b ?? next ?? null) : null));
            }}
          />
            </>
          )}
          <button
            type="button"
            onClick={togglePanel}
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
            title={t("search.open") + hint("search")}
            aria-label={t("search.open")}
            className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <Search size={16} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-haspopup="dialog"
            title={t("settings.open") + hint("settings")}
            aria-label={t("settings.open")}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <Settings2 size={15} aria-hidden />
            <span className="hidden @[92rem]:inline">{t("settings.open")}</span>
          </button>
        </div>
      </header>

      {/* Body: binder, main view, side panel */}
      <div className="relative grid min-h-0 overflow-hidden" style={{ gridTemplateColumns: columns, gridTemplateRows: beside && narrow ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)" }}>
        {((narrow && showBinder) || (tight && showPanel)) && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={t("app.closeSide")}
            onClick={() => {
              if (narrow) setBinderOpen(false);
              setPanelOpen(false);
            }}
            className="absolute inset-0 z-30 cursor-default bg-ink/25"
          />
        )}
        {showBinder && (
          <aside className={`min-h-0 overflow-hidden border-r border-rule ${narrow ? "absolute inset-y-0 left-0 z-40 w-[min(320px,calc(100%-48px))] bg-desk shadow-2xl" : ""}`}>
            <Binder
              onGo={go}
              sections={sections}
              selectedId={selectedId}
              wordCounts={wordCounts}
              onSelect={select}
              onAddMedia={addMedia}
              onAddVideoLink={addVideoLink}
              onAddWebPage={(address) => setWebPage(address ?? "")}
              onImport={setImportFile}
              onImportGoogle={() => void importGoogle()}
              onAddDrawing={addDrawing}
              onOpenAtlas={() => setSelectedId(ATLAS)}
              atlasOpen={selectedId === ATLAS}
              onAddMap={addMap}
              onAdd={addNode}
              // Plays and collections of monologues have acts and parts; films, radio and comics go by scene.
              screenplay={projectKind === "screenplay" && scriptFormat !== "stage" && scriptFormat !== "monologue"}
              {...binderEdit}
            />
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-col">
        {docTabs.length > 0 && !composeNow && (
          <div role="tablist" aria-label={t("docTabs.label")} className="flex shrink-0 overflow-x-auto border-b border-rule bg-chrome">
            {docTabs.map((id) => {
              const n = allNodes.find((x) => x.id === id);
              if (!n) return null;
              return (
                <div key={id} className={`flex max-w-56 shrink-0 items-center border-r border-rule ${selectedId === id ? "bg-paper font-medium" : "text-graphite"}`}>
                  <button type="button" role="tab" aria-selected={selectedId === id} onClick={() => select(id)} className="min-w-0 truncate py-1.5 pl-3 text-[13px] hover:text-ink">
                    {n.title}
                  </button>
                  <button type="button" onClick={() => setDocTabs((l) => l.filter((x) => x !== id))} aria-label={t("docTabs.close", { title: n.title })} className="mx-1 rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink">
                    <X size={12} aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <main
          ref={pane}
          className={`desk-surface min-h-0 flex-1 ${galley || view === "book" || view === "drawing" || view === "atlas" || view === "map" || view === "timeline" || (view === "media" && node?.mime === "application/pdf") ? "overflow-hidden" : `overflow-y-auto px-6 pb-10 ${!isScript && editor && !(view !== "text" || storyboardOn || galley || (drawerClosed && docNode?.kind === "scene")) ? "" : "pt-10"}`}`}
        >
          {!isScript && editor && onPage && !composeNow && (
            <FormatBar
              editor={editor}
              styles={typeStyles}
              styleName={styleName}
              onEditStyles={(focus) => setStylesOpen({ focus })}
              onStyles={(styles) => changeSettings({ styles })}
              onComment={() => {
                const id = `cm-${Date.now().toString(36)}`;
                const color = COMMENT_COLORS[commentsIn(editor.state.doc).length % COMMENT_COLORS.length];
                if (!editor.chain().addComment(id, color).run()) return;
                if (narrow) setBinderOpen(false);
                setPanelOpen(true);
                setTab("comments");
              }}
            />
          )}
          {/* The page stays mounted even when you look at something else: the editor keeps its state. */}
          <article
            hidden={view !== "text" || storyboardOn || galley || (drawerClosed && docNode?.kind === "scene")}
            className={`manuscript sheet relative mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.5rem,6vw,5rem)] pt-14 pb-24 ${isScript ? `screenplay script-${ownScript ? "own" : scriptFormat}` : ""}`}
          >
            {isScript && ownScript && <style>{ownCss(ownScript)}</style>}
            {isScript && editor && (
              <ScreenplayBar
                editor={editor}
                production={settings.production}
                onProduction={(production) => changeSettings({ production })}
                onLock={lockScript}
                format={scriptFormat}
                tone={settings.scriptTone}
                onFormat={(k) => changeSettings({ scriptFormat: k.format === "film" ? undefined : k.format, scriptTone: k.tone, ownScript: undefined })}
                ownList={settings.ownScripts ?? []}
                own={ownScript}
                onOwn={(id) => {
                  const own = settings.ownScripts?.find((x) => x.id === id);
                  if (own) changeSettings({ ownScript: id, scriptFormat: own.base === "film" ? undefined : own.base });
                }}
                onEditOwn={() => setOwnScriptsOpen(true)}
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
              <StatusLine id={docNode?.status} />
              {docNode?.kind === "scene" && !docNode.matter && !composeNow && (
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
                {t(docNode?.matter ? `matter.empty.${docNode.matter}` : "editor.emptyScene")}
              </p>
            )}
            {editor && !isScript && !composeNow && <Ruler editor={editor} />}
            <EditorContent editor={editor} />
            {/* Notes at the foot of the sheet, for prose (a screenplay has none). */}
            {editor && !isScript && !composeNow && docNode?.kind === "scene" && <NotesFoot editor={editor} version={edits} cited={citedTitles} />}
          </article>
          {onPage && !composeNow && (
            <ReadAloud
              language={settings.manuscriptLanguage}
              text={() => {
                const sel = getSelection();
                return sel || sceneText();
              }}
            />
          )}
          {onPage && !composeNow && (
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
              <p className="mt-4 text-[22px] leading-snug">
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
                setSections((secs) =>
                  secs.map((s) => {
                    if (folderId !== DRAFT) return { ...s, nodes: reorderIn(s.nodes, folderId, from, to) };
                    if (s.id !== "manuscript") return s;
                    const nodes = [...s.nodes];
                    nodes.splice(to, 0, ...nodes.splice(from, 1));
                    return { ...s, nodes };
                  }),
                )
              }
              onPostitsChange={(folderId, list) => setPostits((p) => ({ ...p, [folderId]: list }))}
              addVideoFile={async (f) => {
                const id = `md-${Date.now()}`;
                const added: BinderNode = { id, kind: "media", title: f.name.replace(/\.[^.]+$/, ""), src: URL.createObjectURL(f), mime: f.type };
                setSections((secs) => secs.map((s) => (s.id === "research" ? { ...s, nodes: [...s.nodes, added] } : s)));
                return id;
              }}
              mediaSrc={(id) => allNodes.find((n) => n.id === id)?.src}
              onFolderText={node.id === DRAFT || projectKind === "screenplay" ? undefined : () => openFolderText(node.id)}
              onPatch={patchNode}
              columns={(settings.outline as OutlineColumn[] | undefined) ?? outlineDefault}
              mode={boardMode}
              onMode={setBoardMode}
              transcribe={
                settings.dictationEngine === "qwen-local"
                  ? (audio) => transcribe(settings.dictationUrl, audio, settings.manuscriptLanguage, settings.dictationModel)
                  : undefined
              }
            >
              {boardMode === "outline" && (
                <Outliner
                  nodes={node.children ?? []}
                  wordsOf={folderWords}
                  columns={(settings.outline as OutlineColumn[] | undefined) ?? outlineDefault}
                  onColumns={(outline) => changeSettings({ outline })}
                  onOpen={select}
                  onPatch={patchNode}
                />
              )}
              {boardMode === "text" && <Continuous nodes={node.children ?? []} html={readable} onOpen={select} />}
            </Board>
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
              ollamaUrl={settings.ollamaUrl}
              model={settings.localModels.pdf}
              onSetupAi={() => { setSettingsSection("local"); setSettingsOpen(true); }}
              onAnswer={(question, by) => logAi({ role: "researcher", by, about: node.id, what: question.slice(0, 80), outcome: "proposed" })}
            />
          )}
          {view === "media" && node && node.mime !== "application/pdf" && (
            <MediaView node={node} onChange={(patch) => patchNode(node.id, patch)} />
          )}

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

          {view === "map" && !node && (
            <div className="grid h-full place-content-center justify-items-center gap-4 px-6 text-center">
              <p className="max-w-md text-[14px] text-graphite">{t("concept.none")}</p>
              <button type="button" onClick={addMap} className="rounded-md bg-ink px-4 py-2 text-[13.5px] text-paper hover:opacity-85">
                {t("binder.addMap")}
              </button>
            </div>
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
        </div>

        {beside && editor && (
          <SecondPane
            node={beside}
            html={docs.current[beside.id] ?? ""}
            main={editor}
            writable={hasPage(beside) && !(drawerClosed && beside.kind === "scene")}
            documents={relatable.filter((n) => n.id !== docIdRef.current && n.id !== beside.id)}
            sheet={projectKind === "screenplay" && beside.kind === "scene" ? `screenplay script-${ownScript ? "own" : scriptFormat}` : ""}
            bar={(second) =>
              projectKind === "screenplay" && beside.kind === "scene" ? null : (
                <FormatBar
                  editor={second}
                  styles={typeStyles}
                  styleName={styleName}
                  onEditStyles={(focus) => setStylesOpen({ focus })}
              onStyles={(styles) => changeSettings({ styles })}
                  onComment={() => second.chain().addComment(`cm-${Date.now().toString(36)}`, COMMENT_COLORS[commentsIn(second.state.doc).length % COMMENT_COLORS.length]).run()}
                />
              )
            }
            onChange={(id, html, second) => {
              docs.current[id] = html;
              setWordCounts((w) => ({ ...w, [id]: countWords(countableText(second.state.doc)) }));
              setEdits((n) => n + 1);
              const heading = projectKind === "screenplay" && second.state.doc.firstChild?.type.name === "sp_heading" ? second.state.doc.firstChild.textContent.trim() : "";
              if (heading && headingRef.current[id] !== heading) {
                headingRef.current[id] = heading;
                patchNode(id, { title: heading.toUpperCase() });
              }
            }}
            onSplit={(id, html, heading) => setBesideId(splitInto(id, html, heading))}
            onPick={openBeside}
            onSwap={() => (beside.kind === "folder" ? openFolderText(beside.id) : select(beside.id))}
            onClose={() => setBesideId(null)}
          />
        )}

        {showPanel && (
          <aside aria-label={t("panel.label")} className={`flex min-h-0 flex-col border-l border-rule bg-chrome ${tight ? "absolute inset-y-0 right-0 z-40 w-[min(420px,calc(100%-32px))] shadow-2xl" : ""}`}>
            <div role="tablist" className="flex flex-wrap border-b border-rule px-1.5">
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setTab(id)}
                  className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2 py-2 text-[13px] ${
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
              {activeTab === "info" &&
                (card ? (
                  <Inspector key={card.id} node={card} sectionTypes={projectKind === "screenplay" ? null : settings.printLayout?.sections} words={folderWords(card)} inManuscript={cardInBook} onPatch={patchNode} onEditLists={openLists} fromText={fromText(htmlToLines(readable(card.id)))} documents={relatable} onReference={setReferenceId} />
                ) : (
                  <p className="p-4 text-[13.5px] text-graphite">{t("inspector.nothing")}</p>
                ))}
              {activeTab === "notes" && notePage && (
                <NotesPanel
                  key={notePage.id}
                  title={notePage.title}
                  value={notes[notePage.id] ?? ""}
                  onChange={(v) => setNotes((n) => ({ ...n, [notePage.id]: v }))}
                />
              )}
              {activeTab === "comments" && editor && docNode && hasPage(docNode) && (
                <CommentsPanel key={docNode.id} editor={editor} title={docNode.title} />
              )}
              {activeTab === "versions" && docNode && hasPage(docNode) && (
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
                  onAcceptHouse={acceptHouse}
                  onSetupHouse={() => {
                    setSettingsSection("house");
                    setSettingsOpen(true);
                  }}
                  canRun={!!docNode && hasPage(docNode) && (wordCounts[docIdRef.current] ?? 0) > 0}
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
        styles={typeStyles.map((s) => ({ id: s.id, name: styleName(s), kind: s.kind }))}
        onReplace={applyReplacements}
        onOpen={(id, text) => (text ? openQuote(id, text) : select(id))}
      />
      {webPage !== null && <WebPageDialog start={webPage} onAdd={addWebPage} onClose={() => setWebPage(null)} />}

      <ImportDialog file={importFile} onClose={() => setImportFile(null)} onImport={doImport} />

      <StylesDialog
        open={!!stylesOpen}
        focus={stylesOpen ? stylesOpen.focus : undefined}
        styles={typeStyles}
        onChange={(styles) => changeSettings({ styles })}
        onClose={() => setStylesOpen(false)}
        editor={editor}
        styleName={styleName}
      />
      <SettingsDialog
        project={{ root: folder.current, title: projectTitle, onOpenCopy: async (h) => (await save(), openFolder(h)) }}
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
      <footer inert={composeNow} className={`${composeNow ? "invisible overflow-hidden " : ""}flex items-center ${narrow ? "gap-4 overflow-x-auto whitespace-nowrap [scrollbar-width:none] *:shrink-0" : "gap-5"} border-t border-rule px-4 text-[12.5px] text-graphite tabular-nums`}>
        {view === "text" && docNode?.kind === "scene" && !isScript && (
          <>
            <span>{t("footer.scene", { count: wordCounts[docIdRef.current] ?? 0 })}</span>
            {settings.house?.maxChars && (
              <span className={pieceChars > settings.house.maxChars ? "text-pencil-red" : ""}>
                {t("house.length", { done: nf.format(pieceChars), max: nf.format(settings.house.maxChars) })}
              </span>
            )}
          </>
        )}
        {storyboardOn && (
          <span>
            {t("storyboard.footer", {
              count: shots.length,
              time: `${Math.floor(shots.reduce((n, x) => n + x.seconds, 0) / 60)}:${String(shots.reduce((n, x) => n + x.seconds, 0) % 60).padStart(2, "0")}`,
            })}
          </span>
        )}
        {view === "text" && isScript && !storyboardOn && <span>{scriptLength([docIdRef.current], false)}</span>}
        {projectKind === "screenplay" && <span>{scriptLength(manuscriptIds, true)}</span>}
        {view === "text" && docNode?.kind !== "scene" && (
          <span>{t("binder.words", { count: wordCounts[docIdRef.current] ?? 0 })}</span>
        )}
        {view === "board" && <span>{t("footer.folder", { count: folderWords(node) })}</span>}
        <span>{t("footer.manuscript", { count: nf.format(manuscriptWords) })}</span>
        <button type="button" onClick={() => setGoalsOpen(true)} aria-haspopup="dialog" title={t("goals.title")} className="flex items-center gap-2 rounded px-1 hover:bg-desk-deep hover:text-ink">
          {t("footer.goal", { done: nf.format(written), goal: nf.format(settings.dailyGoal) })}
          <span className="h-1 w-20 overflow-hidden rounded-full bg-desk-deep" aria-hidden>
            <span className="block h-full bg-ink" style={{ width: `${Math.min(100, (written / Math.max(1, settings.dailyGoal)) * 100)}%` }} />
          </span>
        </button>
        <button type="button" onClick={() => setToolTab(timer.session ? "timer" : "synonyms")} aria-haspopup="dialog" title={t("writingTools.title")} className={`rounded px-1 hover:bg-desk-deep hover:text-ink ${timer.done ? "font-medium text-ink" : ""}`}>
          {timer.done ? t("writingTools.timer.over") : timer.session ? t("writingTools.timer.footer", { time: clock(timer.left) }) : t("writingTools.open")}
        </button>
        {othersOpen.length > 0 && (
          <span className="ml-auto text-pencil-blue" title={t("sync.othersHint")}>
            {t("sync.others", { names: othersOpen.join(", "), count: othersOpen.length })}
          </span>
        )}
        {update && (
          <span className={othersOpen.length ? "flex items-center gap-2" : "ml-auto flex items-center gap-2"} role="status">
            {t(installing === "failed" ? "update.failed" : installing ? "update.installing" : "update.available", { version: update.version })}
            {update.install && installing !== "failed" ? (
              <button
                type="button"
                disabled={installing === "busy"}
                onClick={() => {
                  setInstalling("busy");
                  // The text is saved before the app restarts; if it cannot be, nothing is installed.
                  void saveRef.current()
                    .then((saved) => (saved ? update.install!() : Promise.reject(new Error("not saved"))))
                    .catch(() => setInstalling("failed"));
                }}
                className="text-pencil-blue underline underline-offset-2 disabled:no-underline disabled:opacity-60"
              >
                {t("update.install")}
              </button>
            ) : (
              <button type="button" onClick={() => void openUrl(update.url)} className="text-pencil-blue underline underline-offset-2">
                {t("update.download")}
              </button>
            )}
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
        {google && (
          <span className={othersOpen.length || update ? "flex items-center gap-2" : "ml-auto flex items-center gap-2"} role="status">
            {t(google === "busy" ? "import.googleBusy" : "import.googleFailed")}
            {google === "failed" && (
              <button type="button" onClick={() => setGoogle(null)} className="hover:text-ink">
                {t("import.googleDismiss")}
              </button>
            )}
          </span>
        )}
        {scrivReport && <ScrivenerReport state={scrivReport} onClose={() => setScrivReport(null)} />}
        {undo && (
          <span className={othersOpen.length || update ? "flex items-center gap-2" : "ml-auto flex items-center gap-2"} role="status">
            {undo.said ?? t("binder.edit.deleted", { title: undo.title })}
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
      {composeNow && <Composition editor={editor} pane={pane} words={t("footer.scene", { count: wordCounts[docIdRef.current] ?? 0 })} onExit={() => setComposing(false)} />}
      {reference && (
        <QuickReference
          key={reference.id}
          node={reference}
          html={readable(reference.id)}
          onOpen={() => {
            setReferenceId(null);
            select(reference.id);
          }}
          onClose={() => setReferenceId(null)}
        />
      )}
      {toolTab && (
        <WritingTools
          tab={toolTab}
          onTab={setToolTab}
          onClose={() => setToolTab(null)}
          editor={editor}
          editable={onPage}
          lang={settings.manuscriptLanguage}
          storyYear={settings.storyYear}
          taken={characterNodes.map((n) => n.title)}
          onCharacter={(title) => {
            const id = `pc-${Date.now()}`;
            docs.current[id] = "";
            setSections((secs) => secs.map((s) => (s.id === "characters" ? { ...s, nodes: [...s.nodes, { id, kind: "character", title }] } : s)));
          }}
          openText={htmlToLines(withoutAnnotations(editor?.getHTML() ?? ""))}
          manuscriptText={() => {
            if (editor) docs.current[docIdRef.current] = editor.getHTML();
            return manuscriptIds.map((id) => htmlToLines(withoutAnnotations(docs.current[id] ?? "")));
          }}
          timer={timer}
        />
      )}
      {templates && <TemplatesDialog mode={templates} title={projectTitle} onCreate={createFromTemplate} onMake={templateOf} onClose={() => setTemplates(null)} />}
      {ownScriptsOpen && (
        <ScriptFormatDialog
          list={settings.ownScripts ?? []}
          active={settings.ownScript}
          base={scriptFormat}
          onChange={(list, id) => {
            const own = list.find((x) => x.id === id);
            changeSettings({ ownScripts: list.length ? list : undefined, ownScript: own?.id, ...(own && { scriptFormat: own.base === "film" ? undefined : own.base }) });
          }}
          onClose={() => setOwnScriptsOpen(false)}
        />
      )}
      {goalsOpen && (
        <GoalsDialog
          onClose={() => setGoalsOpen(false)}
          goals={settings.goals ?? {}}
          onGoals={(goals) => changeSettings({ goals })}
          dailyGoal={settings.dailyGoal}
          onDailyGoal={(dailyGoal) => changeSettings({ dailyGoal })}
          history={settings.history ?? []}
          words={manuscriptWords}
          written={written}
          stats={{
            chars: manuscriptIds.reduce((n, id) => n + htmlToLines(withoutAnnotations(docs.current[id] ?? "")).replace(/\n/g, "").length, 0),
            scenes: manuscriptIds.length,
            started: manuscriptIds.filter((id) => wordCounts[id]).length,
          }}
        />
      )}
    </div>
    </ListsProvider>
  );
}

/** The open item's status, under its title. */
function StatusLine({ id }: { id?: string }) {
  const status = useLists().status(id);
  return status ? <p className="mt-3 text-[12.5px] text-graphite">{status.name}</p> : null;
}
