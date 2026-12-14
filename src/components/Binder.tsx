import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  FileUp,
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
} from "lucide-react";
import type { BinderNode, NodeKind, SceneStatus, Section, SectionId } from "../data/sample";
import { Menu } from "./Menu";

const kindIcon: Partial<Record<NodeKind, typeof FileText>> = {
  scene: FileText,
  note: NotebookPen,
  character: User,
  place: MapPin,
  drawing: PencilRuler,
  map: Network,
};

// A scene's status reads from the dot's fill, not just its color.
const statusDot: Record<SceneStatus, string> = {
  todo: "border border-graphite/60 bg-transparent",
  draft: "border border-graphite bg-[linear-gradient(90deg,var(--color-graphite)_50%,transparent_50%)]",
  revision: "bg-pencil-red",
  final: "bg-ink",
};

/** What the "+" of a section can add. */
export type NewKind = "scene" | "chapter" | "part" | "note" | "character" | "place";

interface Edit {
  /** The node whose title is being edited in place (a new one starts this way). */
  renamingId: string | null;
  onRenaming: (id: string | null) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
  canMove: (id: string, by: -1 | 1) => boolean;
}

interface Props extends Edit {
  sections: Section[];
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
  onAdd: (kind: NewKind) => void;
  onAddMedia: (files: FileList) => void;
  onAddDrawing: () => void;
  onOpenAtlas: () => void;
  atlasOpen: boolean;
  onAddMap: () => void;
  onImport: (file: File) => void;
  /** Screenplays have scenes but no parts or chapters in the menu. */
  screenplay?: boolean;
}

const iconButton = "rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink";
const menuItem = "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none";

export function Binder(props: Props) {
  const { sections, onAdd, onAddMedia, onAddDrawing, onOpenAtlas, atlasOpen, onAddMap, onImport, screenplay } = props;
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);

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
              ] as [string, typeof Plus, () => void][])),
          [t("import.button"), FileUp, () => importInput.current?.click()],
        ]);
      case "research":
        return many(t("binder.add.research"), [
          [t("binder.add.note"), NotebookPen, () => onAdd("note")],
          [t("binder.addMedia"), ImagePlus, () => fileInput.current?.click()],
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
        accept="image/*,application/pdf"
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
      {sections.map((section) => {
        const isResearch = section.id === "research";
        return (
          <div
            key={section.id}
            className={`mb-5 rounded-md ${isResearch && dropping ? "bg-blue-wash outline-1 outline-pencil-blue outline-dashed" : ""}`}
            title={isResearch ? t("binder.dropHint") : undefined}
            onDragOver={
              isResearch
                ? (e) => {
                    if (e.dataTransfer.types.includes("Files")) {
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
                    if (e.dataTransfer.files.length) onAddMedia(e.dataTransfer.files);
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
              {addControl(section.id)}
            </div>
            <ul role="tree">
              {section.nodes.map((node) => (
                <TreeItem key={node.id} node={node} depth={0} {...props} />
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

/** Rename, move, delete: the "…" at the end of each row. */
function RowMenu({ node, edit }: { node: BinderNode; edit: Edit }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const count = (n: BinderNode): number => (n.children ?? []).reduce((a, c) => a + 1 + count(c), 0);
  const inside = count(node);
  return (
    <Menu
      label={t("binder.edit.menu", { title: node.title })}
      trigger={<MoreHorizontal size={14} />}
      triggerClassName="row-menu rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
    >
      {(close) => (
        <>
          <button type="button" role="menuitem" className={menuItem} onClick={() => (close(), edit.onRenaming(node.id))}>
            <Pencil size={14} className="text-graphite" aria-hidden />
            {t("binder.edit.rename")}
          </button>
          <button type="button" role="menuitem" disabled={!edit.canMove(node.id, -1)} className={`${menuItem} disabled:opacity-40`} onClick={() => (close(), edit.onMove(node.id, -1))}>
            <ArrowUp size={14} className="text-graphite" aria-hidden />
            {t("binder.edit.up")}
          </button>
          <button type="button" role="menuitem" disabled={!edit.canMove(node.id, 1)} className={`${menuItem} disabled:opacity-40`} onClick={() => (close(), edit.onMove(node.id, 1))}>
            <ArrowDown size={14} className="text-graphite" aria-hidden />
            {t("binder.edit.down")}
          </button>
          <div className="my-1 h-px bg-rule" role="separator" />
          {confirm ? (
            <button type="button" role="menuitem" className={`${menuItem} text-pencil-red`} onClick={() => (close(), setConfirm(false), edit.onDelete(node.id))}>
              <Trash2 size={14} aria-hidden />
              {inside ? t("binder.edit.confirmWith", { title: node.title, count: inside }) : t("binder.edit.confirm", { title: node.title })}
            </button>
          ) : (
            <button type="button" role="menuitem" className={`${menuItem} text-pencil-red`} onClick={() => setConfirm(true)}>
              <Trash2 size={14} aria-hidden />
              {t("binder.edit.delete")}
            </button>
          )}
        </>
      )}
    </Menu>
  );
}

function TreeItem(props: Edit & {
  node: BinderNode;
  depth: number;
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
}) {
  const { node, depth, selectedId, wordCounts, onSelect } = props;
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const selected = node.id === selectedId;
  const rowClass = (sel: boolean) =>
    `group flex w-full items-center gap-2 rounded-md py-1 pr-1 text-left text-[13.5px] ${
      sel ? "bg-paper shadow-[0_0_0_1px_var(--color-rule)]" : "hover:bg-desk-deep"
    }`;
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "F2") {
      e.preventDefault();
      props.onRenaming(node.id);
    }
  };

  if (node.kind === "folder") {
    return (
      <li role="treeitem" aria-expanded={open} aria-selected={selected}>
        <div className={rowClass(selected)} style={{ paddingLeft: `${4 + depth * 14}px` }}>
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
            onClick={() => onSelect(node.id)}
            onDoubleClick={() => props.onRenaming(node.id)}
            onKeyDown={keys}
            aria-current={selected ? "page" : undefined}
            className="flex min-w-0 flex-1 text-left font-medium"
          >
            <Title node={node} edit={props} className="min-w-0 flex-1 truncate" />
          </button>
          <RowMenu node={node} edit={props} />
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
    node.kind === "media" ? (node.mime === "application/pdf" ? FileText : ImageIcon) : (kindIcon[node.kind] ?? FileText);
  const words = wordCounts[node.id] ?? 0;

  return (
    <li role="treeitem" aria-selected={selected}>
      <div className={rowClass(selected)} style={{ paddingLeft: `${8 + depth * 14 + 16}px` }}>
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          onDoubleClick={() => props.onRenaming(node.id)}
          onKeyDown={keys}
          aria-current={selected ? "page" : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {node.status ? (
            <span
              className={`size-2 shrink-0 rounded-full ${statusDot[node.status]}`}
              title={t(`status.${node.status}`)}
              aria-label={t(`status.${node.status}`)}
            />
          ) : (
            <Icon size={14} className="shrink-0 text-graphite" aria-hidden />
          )}
          <Title node={node} edit={props} className="min-w-0 flex-1 truncate" />
          {node.kind === "scene" && words > 0 && (
            <span className="shrink-0 text-[12px] tabular-nums text-graphite">{words.toLocaleString()}</span>
          )}
        </button>
        <RowMenu node={node} edit={props} />
      </div>
    </li>
  );
}
