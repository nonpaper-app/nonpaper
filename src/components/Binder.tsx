import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { canLinkOutside } from "../media/outside";
import { FileOutput, FileSymlink, ArrowDownAZ, ArrowLeft, ArrowRight, Columns2, FolderOpen, ListFilter, PanelTop, TextInitial,
  Bookmark,
  BookOpenText,
  Folder,
  PictureInPicture2,
  Search,
  X,
  BookPlus,
  BookX,
  Check,
  Copy,
  Merge,
  Scissors,
  Undo2,
  ChevronRight,
  Film,
  Link2,
  FileUp,
  Cloud,
  ArrowDown,
  ArrowUp,
  FolderPlus,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Trash2,
  FileText,
  ImageIcon,
  Map as MapIcon,
  MapPin,
  Network,
  NotebookPen,
  PencilRuler,
  Plus,
  User,
  Globe,
} from "lucide-react";
import { matters, type BinderNode, type Matter, type NodeKind, type Section, type SectionId } from "../data/sample";
import { StatusDot, useLists } from "../project/lists";
import { findNode } from "../data/tree";
import { Menu } from "./Menu";
import { nodeIcons } from "./nodeIcons";
import { TEXT_EXTENSIONS } from "../import/materials";

const kindIcon: Partial<Record<NodeKind, typeof FileText>> = {
  scene: FileText,
  note: NotebookPen,
  character: User,
  place: MapPin,
  drawing: PencilRuler,
  map: Network,
};

/** What the "+" of a section can add. */
export type NewKind = "scene" | "chapter" | "part" | "note" | "character" | "place" | Matter;

export const sortKeys = ["title", "when", "status", "label"] as const;
export type SortKey = (typeof sortKeys)[number];

interface Edit {
  /** The items an action on this row is about: the whole selection when the row is part of it. */
  targets: (id: string) => string[];
  picked: Set<string>;
  onPick: (id: string, section: SectionId, e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }) => boolean;
  /** The node whose title is being edited in place (a new one starts this way). */
  renamingId: string | null;
  onRenaming: (id: string | null) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (ids: string[]) => void;
  onMove: (id: string, by: -1 | 1) => void;
  canMove: (id: string, by: -1 | 1) => boolean;
  /** Drops a dragged item before or after another, or inside a folder (same section only). */
  onDrop: (ids: string[], target: string, where: "before" | "after" | "inside") => void;
  onDuplicate: (id: string) => void;
  /** Splits the scene open in the editor at the cursor; only offered for that scene. */
  onSplit?: (id: string) => void;
  canSplit: (id: string) => boolean;
  onMergeNext: (id: string) => void;
  canMergeNext: (id: string) => boolean;
  onPatch: (ids: string[], patch: Partial<BinderNode>) => void;
  /** Puts the items in a new folder, where the first of them was. */
  onGroup: (ids: string[]) => void;
  /** Keeps the document in sight in its own panel while another is written. */
  onReference: (id: string) => void;
  onNewLabel: (name: string) => string;
  /** Opens the text a folder holds of its own; undefined where folders have none (scripts). */
  onFolderText?: (id: string) => void;
  /** Takes a folder away and leaves what it held in its place. */
  onUngroup: (id: string) => void;
  /** Puts what a folder holds (or a whole section) in order. */
  onSort: (at: { folder: string } | { section: SectionId }, by: SortKey) => void;
  /** Opens the document in the second page, beside the first. */
  onBeside: (id: string) => void;
  /** Keeps the document as a tab above the page. */
  onTab: (id: string) => void;
  /** Copies items, with all they hold, into another project. */
  onCopyTo: (ids: string[]) => void;
  /** Keeps a link to a file that stays where it is on the computer. */
  onAddOutside: () => void;
  /** The trash: items there go back where they were, or away for good. */
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
  onEmptyTrash: () => void;
}

interface Props extends Omit<Edit, "targets" | "picked" | "onPick"> {
  sections: Section[];
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
  /** Back (-1) and forward (1) through the documents opened. */
  onGo: (step: 1 | -1) => void;
  onAdd: (kind: NewKind) => void;
  onAddMedia: (files: FileList) => void;
  /** A video on the web: a new item in Materials that asks for its link. */
  onAddVideoLink: () => void;
  /** A web page to keep as a note; `address` when a link was dropped here. */
  onAddWebPage: (address?: string) => void;
  onAddDrawing: () => void;
  onOpenAtlas: () => void;
  atlasOpen: boolean;
  onAddMap: () => void;
  onImport: (file: File) => void;
  /** Picks a document in Google Drive and opens it in the import dialog. */
  onImportGoogle: () => void;
  /** Screenplays have scenes but no parts or chapters in the menu. */
  screenplay?: boolean;
}

const iconButton = "rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink";
const menuItem = "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none";

export function Binder(props: Props) {
  const { sections, onAdd, onAddMedia, onAddVideoLink, onAddDrawing, onOpenAtlas, atlasOpen, onAddMap, onImport, onImportGoogle, screenplay } = props;
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const [filter, setFilter] = useState("");
  // ⌘-click adds a row to the selection, ⇧-click extends it; all in one section.
  const [pick, setPick] = useState<{ section: SectionId; ids: Set<string>; last: string } | null>(null);
  const picked = pick?.ids ?? new Set<string>();
  const edit: Edit = {
    ...props,
    picked,
    targets: (id) => {
      if (!picked.has(id) || picked.size < 2) return [id];
      // In the order of the binder, without what is already inside a picked folder.
      const out: string[] = [];
      const walk = (list: BinderNode[]) => {
        for (const n of list) {
          if (picked.has(n.id)) out.push(n.id);
          else if (n.children) walk(n.children);
        }
      };
      walk(sections.find((s) => s.id === pick!.section)?.nodes ?? []);
      return out;
    },
    onPick: (id, section, e) => {
      if (e.metaKey || e.ctrlKey) {
        const ids = new Set(pick?.section === section ? pick.ids : sections.find((s) => s.id === section && findNode(s.nodes, props.selectedId)) ? [props.selectedId] : []);
        if (!ids.delete(id)) ids.add(id);
        setPick({ section, ids, last: id });
        return true;
      }
      if (e.shiftKey) {
        const order: string[] = [];
        const walk = (list: BinderNode[]) => list.forEach((n) => (order.push(n.id), walk(n.children ?? [])));
        walk(sections.find((s) => s.id === section)?.nodes ?? []);
        const from = order.indexOf(pick?.section === section ? pick.last : props.selectedId);
        const to = order.indexOf(id);
        if (from < 0) return false;
        setPick({ section, ids: new Set(order.slice(Math.min(from, to), Math.max(from, to) + 1)), last: order[from] });
        return true;
      }
      if (pick) setPick(null);
      return false;
    },
  };
  const { statuses, labels, keywords } = useLists();
  const [meta, setMeta] = useState<{ status?: string; label?: string; keyword?: string }>({});
  const byMeta = !!(meta.status || meta.label || meta.keyword);
  const words = filter.trim().toLocaleLowerCase();
  const wanted = !!words || byMeta;
  /** The rows whose title matches, with the folders that hold them. */
  const matching = (list: BinderNode[]): BinderNode[] =>
    list.flatMap((n) => {
      const hit =
        n.title.toLocaleLowerCase().includes(words) &&
        (!meta.status || n.status === meta.status) &&
        (!meta.label || n.label === meta.label) &&
        (!meta.keyword || !!n.keywords?.includes(meta.keyword));
      if (hit) return [n];
      const children = matching(n.children ?? []);
      return children.length ? [{ ...n, children }] : [];
    });
  const bookmarks: BinderNode[] = [];
  const findBookmarks = (list: BinderNode[]) => list.forEach((n) => (n.bookmarked && bookmarks.push(n), findBookmarks(n.children ?? [])));
  sections.forEach((s) => s.id !== "trash" && findBookmarks(s.nodes));

  /** The "+" of a section: a menu when there is a choice, a plain button otherwise. */
  const addControl = (id: SectionId) => {
    const one = (label: string, run: () => void) => (
      <button type="button" onClick={run} title={label} aria-label={label} className={iconButton}>
        <Plus size={15} />
      </button>
    );
    const many = (label: string, items: [string, typeof Plus, () => void][]) => (
      <Menu label={label} trigger={<Plus size={15} />} triggerClassName={iconButton}>
        {(close) =>
          items.map(([text, Icon, run]) => (
            <button
              key={text}
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={() => {
                close();
                run();
              }}
            >
              <Icon size={14} className="text-graphite" aria-hidden />
              {text}
            </button>
          ))
        }
      </Menu>
    );
    switch (id) {
      case "manuscript":
        return many(t("binder.add.manuscript"), [
          [t("binder.add.scene"), FileText, () => onAdd("scene")],
          ...(screenplay
            ? []
            : ([
                [t("binder.add.chapter"), FolderPlus, () => onAdd("chapter")],
                [t("binder.add.part"), FolderPlus, () => onAdd("part")],
                ...matters.map((m) => [t(`matter.${m}`), BookOpenText, () => onAdd(m)]),
              ] as [string, typeof Plus, () => void][])),
          [t("import.button"), FileUp, () => importInput.current?.click()],
          [t("import.google"), Cloud, onImportGoogle],
        ]);
      case "research":
        return many(t("binder.add.research"), [
          [t("binder.add.note"), NotebookPen, () => onAdd("note")],
          [t("binder.addMedia"), ImagePlus, () => fileInput.current?.click()],
          [t("binder.addTextFile"), FileUp, () => textInput.current?.click()],
          [t("binder.addVideoLink"), Link2, onAddVideoLink],
          [t("binder.addWebPage"), Globe, () => props.onAddWebPage()],
          ...(canLinkOutside() ? [[t("outside.add"), FileSymlink, () => props.onAddOutside()] as [string, typeof Plus, () => void]] : []),
        ]);
      case "characters":
        return one(t("binder.add.character"), () => onAdd("character"));
      case "places":
        return one(t("binder.add.place"), () => onAdd("place"));
      case "maps":
        return one(t("binder.addMap"), onAddMap);
      case "drawings":
        return one(t("binder.addDrawing"), onAddDrawing);
    }
  };

  return (
    <nav aria-label={t("binder.title")} className="h-full overflow-y-auto px-3 py-4">
      <input
        ref={fileInput}
        type="file"
        accept="image/*,application/pdf,video/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onAddMedia(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={textInput}
        type="file"
        accept={TEXT_EXTENSIONS.map((e) => `.${e}`).join(",")}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onAddMedia(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={importInput}
        type="file"
        accept="application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.odt,application/vnd.oasis.opendocument.text"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImport(f);
          e.target.value = "";
        }}
      />
      <div className="mb-4 flex items-center gap-0.5">
        {([-1, 1] as const).map((step) => (
          <button key={step} type="button" onClick={() => props.onGo(step)} title={t(step < 0 ? "binder.back" : "binder.forward")} aria-label={t(step < 0 ? "binder.back" : "binder.forward")} className="shrink-0 rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
            {step < 0 ? <ArrowLeft size={14} aria-hidden /> : <ArrowRight size={14} aria-hidden />}
          </button>
        ))}
      <div className="relative min-w-0 flex-1">
        <Search size={13} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-graphite" aria-hidden />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setFilter("")}
          placeholder={t("binder.filter")}
          aria-label={t("binder.filter")}
          className="w-full rounded-md border border-transparent bg-desk-deep py-1 pr-6 pl-7 text-[13px] focus:border-rule focus:bg-paper focus:outline-none"
        />
        {filter && (
          <button type="button" onClick={() => setFilter("")} aria-label={t("binder.filterClear")} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-graphite hover:text-ink">
            <X size={13} aria-hidden />
          </button>
        )}
      </div>
        {(statuses.length > 0 || labels.length > 0) && (
          <Menu label={t("binder.filterBy")} triggerClassName={`shrink-0 rounded p-1 hover:bg-desk-deep hover:text-ink ${byMeta ? "bg-ink text-paper" : "text-graphite"}`} trigger={<ListFilter size={14} aria-hidden />}>
            {() => (
              <div className="max-h-[60vh] w-56 overflow-y-auto">
                {(
                  [
                    ["status", t("inspector.status"), statuses],
                    ["label", t("inspector.label"), labels],
                    ["keyword", t("inspector.keywords"), keywords],
                  ] as const
                ).map(([key, title, list]) =>
                  list.length ? (
                    <div key={key}>
                      <p className="px-2.5 pt-1.5 pb-0.5 text-[11.5px] font-semibold text-graphite">{title}</p>
                      {list.map((x) => (
                        <button key={x.id} type="button" role="menuitemcheckbox" aria-checked={meta[key] === x.id} className={menuItem} onClick={() => setMeta((m) => ({ ...m, [key]: m[key] === x.id ? undefined : x.id }))}>
                          {key === "status" ? <StatusDot id={x.id} silent /> : <span className="size-2.5 shrink-0 rounded-sm" style={{ background: x.color }} aria-hidden />}
                          <span className="flex-1 truncate">{x.name}</span>
                          {meta[key] === x.id && <Check size={13} aria-hidden />}
                        </button>
                      ))}
                    </div>
                  ) : null,
                )}
                {byMeta && (
                  <button type="button" role="menuitem" className={`${menuItem} mt-1 border-t border-rule`} onClick={() => setMeta({})}>
                    {t("binder.filterClear")}
                  </button>
                )}
              </div>
            )}
          </Menu>
        )}
      </div>
      {wanted && sections.every((s) => !matching(s.nodes).length) && <p className="px-2 text-[13px] text-graphite">{t("binder.filterNone")}</p>}
      {picked.size > 1 && (
        <p className="mb-3 flex items-center gap-2 px-2 text-[12.5px] text-graphite" role="status">
          {t("binder.picked", { count: picked.size })}
          <button type="button" onClick={() => setPick(null)} className="underline underline-offset-2 hover:text-ink">
            {t("binder.pickedClear")}
          </button>
        </p>
      )}
      {!wanted && bookmarks.length > 0 && (
        <div className="mb-5">
          <h2 className="mb-1 px-2 text-[12.5px] font-semibold text-graphite">{t("binder.bookmarks")}</h2>
          <ul>
            {bookmarks.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => props.onSelect(n.id)} className="flex w-full items-center gap-2 rounded-md py-1 pr-1 pl-2 text-left text-[13.5px] hover:bg-desk-deep">
                  <Bookmark size={13} className="shrink-0 text-graphite" aria-hidden />
                  <span className="truncate">{n.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((section) => {
        if (section.id === "trash" && !section.nodes.length) return null;
        const nodes = wanted ? matching(section.nodes) : section.nodes;
        if (wanted && !nodes.length) return null;
        const isResearch = section.id === "research";
        return (
          <div
            key={section.id}
            className={`mb-5 rounded-md ${isResearch && dropping ? "bg-blue-wash outline-1 outline-pencil-blue outline-dashed" : ""}`}
            title={isResearch ? t("binder.dropHint") : undefined}
            onDragOver={
              isResearch
                ? (e) => {
                    if (e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes("text/uri-list")) {
                      e.preventDefault();
                      setDropping(true);
                    }
                  }
                : undefined
            }
            onDragLeave={isResearch ? () => setDropping(false) : undefined}
            onDrop={
              isResearch
                ? (e) => {
                    e.preventDefault();
                    setDropping(false);
                    const link = e.dataTransfer.getData("text/uri-list").split("\n")[0].trim();
                    if (e.dataTransfer.files.length) onAddMedia(e.dataTransfer.files);
                    else if (link) props.onAddWebPage(link);
                  }
                : undefined
            }
          >
            <div className="mb-1 flex items-center gap-1 px-2">
              <h2 className="flex-1 text-[12.5px] font-semibold text-graphite">{t(`binder.${section.id}`)}</h2>
              {section.id === "places" && (
                <button
                  type="button"
                  onClick={onOpenAtlas}
                  aria-pressed={atlasOpen}
                  title={t("atlas.open")}
                  aria-label={t("atlas.open")}
                  className={`rounded p-0.5 hover:bg-desk-deep hover:text-ink ${atlasOpen ? "text-pencil-blue" : "text-graphite"}`}
                >
                  <MapIcon size={15} />
                </button>
              )}
              {section.id === "trash" ? (
                <button type="button" onClick={props.onEmptyTrash} className="rounded px-1 text-[12px] text-graphite hover:bg-desk-deep hover:text-pencil-red">
                  {t("binder.trashEmpty")}
                </button>
              ) : (
                <>
                  {section.nodes.length > 1 && (
                    <Menu label={t("binder.sort.section", { name: t(`binder.${section.id}`) })} triggerClassName={iconButton} trigger={<ArrowDownAZ size={14} aria-hidden />}>
                      {(close) => sortKeys.map((k) => (
                        <button key={k} type="button" role="menuitem" className={menuItem} onClick={() => (close(), props.onSort({ section: section.id }, k))}>
                          {t(`binder.sort.${k}`)}
                        </button>
                      ))}
                    </Menu>
                  )}
                  {addControl(section.id)}
                </>
              )}
            </div>
            <ul role="tree">
              {nodes.map((node) => (
                <TreeItem
                  key={node.id}
                  {...edit}
                  node={node}
                  depth={0}
                  inTrash={section.id === "trash"}
                  section={section.id}
                  forceOpen={wanted}
                  selectedId={props.selectedId}
                  wordCounts={props.wordCounts}
                  onSelect={props.onSelect}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** The title of a node, or a field to rename it in place (Enter keeps, Esc leaves it as it was). */
function Title({ node, edit, className }: { node: BinderNode; edit: Edit; className: string }) {
  const { t } = useTranslation();
  const field = useRef<HTMLInputElement>(null);
  const renaming = edit.renamingId === node.id;
  useEffect(() => {
    if (!renaming) return;
    // After the page that opens with the row has taken focus (it does so on the next frame).
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => field.current?.select())));
    return () => cancelAnimationFrame(id);
  }, [renaming]);
  if (!renaming) return <span className={className}>{node.title}</span>;
  const done = (keep: boolean) => {
    const title = field.current?.value.trim() ?? "";
    if (keep && title && title !== node.title) edit.onRename(node.id, title);
    edit.onRenaming(null);
  };
  return (
    <input
      ref={field}
      defaultValue={node.title}
      aria-label={t("binder.edit.renameField", { title: node.title })}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") done(true);
        if (e.key === "Escape") done(false);
      }}
      onBlur={() => done(true)}
      className="min-w-0 flex-1 rounded-sm bg-paper px-1 py-0 text-[13.5px] text-ink shadow-[0_0_0_1px_var(--color-pencil-blue)] outline-none"
    />
  );
}

/** Rename, move, copy, split, status, label, in or out of the book, delete: the "…" at the end of each row. */
function RowMenu({ node, edit, inTrash, section }: { node: BinderNode; edit: Edit; inTrash: boolean; section: SectionId }) {
  const { t } = useTranslation();
  const { statuses, labels, status } = useLists();
  const [newLabel, setNewLabel] = useState("");
  const ids = edit.targets(node.id);
  const many = ids.length > 1;
  const item = (label: string, Icon: typeof Plus, run: () => void, opts: { disabled?: boolean; danger?: boolean; checked?: boolean } = {}) => (
    <button
      key={label}
      type="button"
      role={opts.checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={opts.checked}
      disabled={opts.disabled}
      className={`${menuItem} disabled:opacity-40 ${opts.danger ? "text-pencil-red" : ""}`}
      onClick={run}
    >
      <Icon size={14} className={opts.danger ? "" : "text-graphite"} aria-hidden />
      <span className="flex-1">{label}</span>
      {opts.checked && <Check size={13} aria-hidden />}
    </button>
  );
  const sep = <div className="my-1 h-px bg-rule" role="separator" />;
  return (
    <Menu
      label={t("binder.edit.menu", { title: node.title })}
      trigger={<MoreHorizontal size={14} />}
      triggerClassName="row-menu rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
    >
      {(close) =>
        inTrash ? (
          <>
            {item(t("binder.trashRestore"), Undo2, () => (close(), ids.forEach(edit.onRestore)))}
            {sep}
            {item(t("binder.trashDeleteForever"), Trash2, () => (close(), ids.forEach(edit.onDeleteForever)), { danger: true })}
          </>
        ) : (
          <div className="max-h-[70vh] w-60 overflow-y-auto">
            {many && <p className="px-2.5 pt-1 pb-1.5 text-[11.5px] font-semibold text-graphite">{t("binder.picked", { count: ids.length })}</p>}
            {!many && (
              <>
                {item(t("binder.edit.rename"), Pencil, () => (close(), edit.onRenaming(node.id)))}
                {item(t("binder.edit.up"), ArrowUp, () => (close(), edit.onMove(node.id, -1)), { disabled: !edit.canMove(node.id, -1) })}
                {item(t("binder.edit.down"), ArrowDown, () => (close(), edit.onMove(node.id, 1)), { disabled: !edit.canMove(node.id, 1) })}
                {item(t("binder.edit.duplicate"), Copy, () => (close(), edit.onDuplicate(node.id)))}
                {node.kind === "scene" && edit.canSplit(node.id) && item(t("binder.edit.split"), Scissors, () => (close(), edit.onSplit?.(node.id)))}
                {node.kind === "scene" && item(t("binder.edit.mergeNext"), Merge, () => (close(), edit.onMergeNext(node.id)), { disabled: !edit.canMergeNext(node.id) })}
              </>
            )}
            {!many && node.kind === "folder" && (
              <>
                {edit.onFolderText && item(t("binder.edit.folderText"), TextInitial, () => (close(), edit.onFolderText!(node.id)))}
                {item(t("binder.edit.ungroup"), FolderOpen, () => (close(), edit.onUngroup(node.id)))}
                {(node.children?.length ?? 0) > 1 && (
                  <>
                    {sep}
                    <p className="px-2.5 pt-1 pb-0.5 text-[11.5px] font-semibold text-graphite">{t("binder.sort.inside")}</p>
                    {sortKeys.map((k) => item(t(`binder.sort.${k}`), ArrowDownAZ, () => (close(), edit.onSort({ folder: node.id }, k))))}
                    {sep}
                  </>
                )}
              </>
            )}
            {!many && node.kind !== "folder" && node.kind !== "drawing" && node.kind !== "map" && item(t("binder.edit.beside"), Columns2, () => (close(), edit.onBeside(node.id)))}
            {!many && item(t("binder.edit.tab"), PanelTop, () => (close(), edit.onTab(node.id)))}
            {item(t("binder.edit.group"), Folder, () => (close(), edit.onGroup(ids)))}
            {item(t("copyTo.menu"), FileOutput, () => (close(), edit.onCopyTo(ids)))}
            {!many && node.kind !== "folder" && node.kind !== "drawing" && node.kind !== "map" && item(t("binder.edit.reference"), PictureInPicture2, () => (close(), edit.onReference(node.id)))}
            {item(t(node.bookmarked ? "binder.edit.unbookmark" : "binder.edit.bookmark"), Bookmark, () => (close(), edit.onPatch(ids, { bookmarked: node.bookmarked ? undefined : true })))}
            {section === "manuscript" && (
              <>
                {sep}
                {item(
                  t(node.compile === false ? "binder.edit.include" : "binder.edit.exclude"),
                  node.compile === false ? BookPlus : BookX,
                  () => (close(), edit.onPatch(ids, { compile: node.compile === false ? undefined : false })),
                )}
              </>
            )}
            {node.kind === "scene" && (
              <>
                {sep}
                <p className="px-2.5 pt-1 pb-0.5 text-[11.5px] font-semibold text-graphite">{t("binder.edit.status")}</p>
                {statuses.map((st) => (
                  <button key={st.id} type="button" role="menuitemradio" aria-checked={node.status === st.id} className={menuItem} onClick={() => (close(), edit.onPatch(ids, { status: st.id }))}>
                    <StatusDot id={st.id} silent className="ml-0.5" />
                    <span className="flex-1 truncate pl-1">{st.name}</span>
                    {node.status === st.id && <Check size={13} aria-hidden />}
                  </button>
                ))}
                {status(node.status) && (
                  <button type="button" role="menuitem" className={menuItem} onClick={() => (close(), edit.onPatch(ids, { status: undefined }))}>
                    <span className="flex-1 pl-5">{t("binder.edit.noStatus")}</span>
                  </button>
                )}
              </>
            )}
            {sep}
            <p className="px-2.5 pt-1 pb-0.5 text-[11.5px] font-semibold text-graphite">{t("binder.edit.label")}</p>
            <button type="button" role="menuitemradio" aria-checked={!node.label} className={menuItem} onClick={() => (close(), edit.onPatch(ids, { label: undefined }))}>
              <span className="ml-0.5 size-2.5 shrink-0 rounded-sm border border-rule" aria-hidden />
              <span className="flex-1 pl-1">{t("binder.edit.noLabel")}</span>
              {!node.label && <Check size={13} aria-hidden />}
            </button>
            {labels.map((l) => (
              <button key={l.id} type="button" role="menuitemradio" aria-checked={node.label === l.id} className={menuItem} onClick={() => (close(), edit.onPatch(ids, { label: l.id }))}>
                <span className="ml-0.5 size-2.5 shrink-0 rounded-sm" style={{ background: l.color }} aria-hidden />
                <span className="flex-1 truncate pl-1">{l.name}</span>
                {node.label === l.id && <Check size={13} aria-hidden />}
              </button>
            ))}
            <form
              className="px-2 py-1"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newLabel.trim();
                if (!name) return;
                edit.onPatch(ids, { label: edit.onNewLabel(name) });
                setNewLabel("");
                close();
              }}
            >
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder={t("binder.edit.newLabel")}
                aria-label={t("binder.edit.newLabel")}
                className="w-full rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] focus:border-ink focus:outline-none"
              />
            </form>
            {sep}
            {item(t("binder.edit.toTrash"), Trash2, () => (close(), edit.onDelete(ids)), { danger: true })}
          </div>
        )
      }
    </Menu>
  );
}

const DRAG = "application/x-nonpaper-node";

function TreeItem(props: Edit & {
  node: BinderNode;
  depth: number;
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
  inTrash: boolean;
  section: SectionId;
  /** While the binder is filtered, every folder shows what it holds. */
  forceOpen: boolean;
}) {
  const { node, depth, selectedId, wordCounts, inTrash, section } = props;
  const lists = useLists();
  const onSelect = (id: string, e: React.MouseEvent) => {
    if (!props.onPick(id, section, e)) props.onSelect(id);
  };
  const { t } = useTranslation();
  const [shown, setOpen] = useState(true);
  const open = shown || props.forceOpen;
  const [drop, setDrop] = useState<null | "before" | "after" | "inside">(null);
  const selected = node.id === selectedId;
  const label = lists.label(node.label);
  const out = node.compile === false;
  const rowClass = (sel: boolean) =>
    `group relative flex w-full items-center gap-2 rounded-md py-1 pr-1 text-left text-[13.5px] ${
      props.picked.has(node.id) && props.picked.size > 1 ? "bg-blue-wash" : sel ? "bg-paper shadow-[0_0_0_1px_var(--color-rule)]" : "hover:bg-desk-deep"
    } ${drop === "inside" ? "bg-desk-deep outline-1 outline-ink outline-dashed" : ""} ${out ? "opacity-55" : ""}`;
  // Drag a row onto another: the top quarter puts it before, the bottom quarter after, the middle of a folder inside.
  const dnd = inTrash
    ? {}
    : {
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
          e.stopPropagation();
          e.dataTransfer.setData(DRAG, `${section}:${node.id}`);
          e.dataTransfer.effectAllowed = "move";
        },
        onDragOver: (e: React.DragEvent) => {
          if (!e.dataTransfer.types.includes(DRAG)) return;
          e.preventDefault();
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          const y = (e.clientY - r.top) / r.height;
          setDrop(node.kind === "folder" ? (y < 0.25 ? "before" : y > 0.75 ? "after" : "inside") : y < 0.5 ? "before" : "after");
        },
        onDragLeave: () => setDrop(null),
        onDrop: (e: React.DragEvent) => {
          const data = e.dataTransfer.getData(DRAG);
          const where = drop;
          setDrop(null);
          if (!data || !where) return;
          e.preventDefault();
          e.stopPropagation();
          const [from, id] = [data.slice(0, data.indexOf(":")), data.slice(data.indexOf(":") + 1)];
          if (from === section && id !== node.id) props.onDrop(props.targets(id), node.id, where);
        },
      };
  const line = drop === "before" ? "before:absolute before:inset-x-1 before:-top-px before:h-0.5 before:rounded before:bg-ink" : drop === "after" ? "after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded after:bg-ink" : "";
  const swatch = label && <span className="size-2 shrink-0 rounded-sm" style={{ background: label.color }} title={label.name} aria-label={label.name} />;
  const outMark = out && <BookX size={12} className="shrink-0 text-graphite" aria-label={t("binder.edit.outOfBook")} />;
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "F2") {
      e.preventDefault();
      props.onRenaming(node.id);
    }
  };

  const Own = node.icon ? nodeIcons[node.icon] : undefined;

  if (node.kind === "folder") {
    return (
      <li role="treeitem" aria-expanded={open} aria-selected={selected}>
        <div className={`${rowClass(selected)} ${line}`} style={{ paddingLeft: `${4 + depth * 14}px` }} {...dnd}>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label={t(open ? "binder.collapse" : "binder.expand", { title: node.title })}
            className="rounded p-0.5 text-graphite hover:text-ink"
          >
            <ChevronRight size={14} className={`transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
          </button>
          {/* Selecting a folder opens its board. */}
          <button
            type="button"
            onClick={(e) => onSelect(node.id, e)}
            onDoubleClick={() => props.onRenaming(node.id)}
            onKeyDown={keys}
            aria-current={selected ? "page" : undefined}
            className="flex min-w-0 flex-1 text-left font-medium"
          >
            {Own && <Own size={14} className="mr-1.5 mt-0.5 shrink-0 text-graphite" aria-hidden />}
            <Title node={node} edit={props} className="min-w-0 flex-1 truncate" />
          </button>
          {(wordCounts[node.id] ?? 0) > 0 && <TextInitial size={12} className="shrink-0 text-graphite" aria-label={t("binder.edit.hasText")} />}
          {outMark}
          {swatch}
          <RowMenu node={node} edit={props} inTrash={inTrash} section={section} />
        </div>
        {open && node.children && (
          <ul role="group">
            {node.children.map((child) => (
              <TreeItem key={child.id} {...props} node={child} depth={depth + 1} />
            ))}
          </ul>
        )}
      </li>
    );
  }

  const Icon =
    node.kind === "media"
      ? node.mime === "application/pdf"
        ? FileText
        : node.url !== undefined || node.mime?.startsWith("video/")
          ? Film
          : ImageIcon
      : (kindIcon[node.kind] ?? FileText);
  const words = wordCounts[node.id] ?? 0;

  return (
    <li role="treeitem" aria-selected={selected}>
      <div className={`${rowClass(selected)} ${line}`} style={{ paddingLeft: `${8 + depth * 14 + 16}px` }} {...dnd}>
        <button
          type="button"
          onClick={(e) => onSelect(node.id, e)}
          onDoubleClick={() => props.onRenaming(node.id)}
          onKeyDown={keys}
          aria-current={selected ? "page" : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {node.matter ? (
            <BookOpenText size={14} className="shrink-0 text-graphite" aria-label={t(`matter.${node.matter}`)} />
          ) : lists.status(node.status) ? (
            <StatusDot id={node.status} />
          ) : (
            !Own && <Icon size={14} className="shrink-0 text-graphite" aria-hidden />
          )}
          {Own && <Own size={14} className="shrink-0 text-graphite" aria-hidden />}
          <Title node={node} edit={props} className="min-w-0 flex-1 truncate" />
          {outMark}
          {swatch}
          {node.kind === "scene" && words > 0 && (
            <span className="shrink-0 text-[12px] tabular-nums text-graphite">{words.toLocaleString()}</span>
          )}
        </button>
        <RowMenu node={node} edit={props} inTrash={inTrash} section={section} />
      </div>
    </li>
  );
}
