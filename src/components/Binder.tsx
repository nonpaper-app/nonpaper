import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  FileUp,
  FileText,
  ImageIcon,
  ImagePlus,
  Map as MapIcon,
  MapPin,
  Network,
  NotebookPen,
  PencilRuler,
  Plus,
  User,
} from "lucide-react";
import type { BinderNode, NodeKind, SceneStatus, Section } from "../data/sample";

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

interface Props {
  sections: Section[];
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
  onAddMedia: (files: FileList) => void;
  onAddDrawing: () => void;
  onOpenAtlas: () => void;
  atlasOpen: boolean;
  onAddMap: () => void;
  onImport: (file: File) => void;
}

export function Binder({
  sections,
  selectedId,
  wordCounts,
  onSelect,
  onAddMedia,
  onAddDrawing,
  onOpenAtlas,
  atlasOpen,
  onAddMap,
  onImport,
}: Props) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);

  return (
    <nav aria-label={t("binder.title")} className="h-full overflow-y-auto px-3 py-4">
      {sections.map((section) => {
        const isResearch = section.id === "research";
        return (
          <div
            key={section.id}
            className={`mb-5 rounded-md ${isResearch && dropping ? "bg-blue-wash outline-1 outline-pencil-blue outline-dashed" : ""}`}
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
            <div className="mb-1 flex items-center justify-between px-2">
              <h2 className="text-[12.5px] font-semibold text-graphite">{t(`binder.${section.id}`)}</h2>
              {isResearch && (
                <>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    title={`${t("binder.addMedia")}. ${t("binder.dropHint")}`}
                    aria-label={t("binder.addMedia")}
                    className="rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
                  >
                    <ImagePlus size={15} />
                  </button>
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
                </>
              )}
              {section.id === "manuscript" && (
                <>
                  <button
                    type="button"
                    onClick={() => importInput.current?.click()}
                    title={t("import.button")}
                    aria-label={t("import.button")}
                    className="rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
                  >
                    <FileUp size={15} />
                  </button>
                  <input
                    ref={importInput}
                    type="file"
                    accept="application/pdf"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImport(f);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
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
              {section.id === "maps" && (
                <button
                  type="button"
                  onClick={onAddMap}
                  title={t("binder.addMap")}
                  aria-label={t("binder.addMap")}
                  className="rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
                >
                  <Plus size={15} />
                </button>
              )}
              {section.id === "drawings" && (
                <button
                  type="button"
                  onClick={onAddDrawing}
                  title={t("binder.addDrawing")}
                  aria-label={t("binder.addDrawing")}
                  className="rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink"
                >
                  <Plus size={15} />
                </button>
              )}
            </div>
            <ul role="tree">
              {section.nodes.map((node) => (
                <TreeItem
                  key={node.id}
                  node={node}
                  depth={0}
                  selectedId={selectedId}
                  wordCounts={wordCounts}
                  onSelect={onSelect}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function TreeItem({
  node,
  depth,
  selectedId,
  wordCounts,
  onSelect,
}: {
  node: BinderNode;
  depth: number;
  selectedId: string;
  wordCounts: Record<string, number>;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const selected = node.id === selectedId;
  const rowClass = (sel: boolean) =>
    `flex w-full items-center gap-2 rounded-md py-1 pr-2 text-left text-[13.5px] ${
      sel ? "bg-paper shadow-[0_0_0_1px_var(--color-rule)]" : "hover:bg-desk-deep"
    }`;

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
            aria-current={selected ? "page" : undefined}
            className="min-w-0 flex-1 truncate text-left font-medium"
          >
            {node.title}
          </button>
        </div>
        {open && node.children && (
          <ul role="group">
            {node.children.map((child) => (
              <TreeItem
                key={child.id}
                node={child}
                depth={depth + 1}
                selectedId={selectedId}
                wordCounts={wordCounts}
                onSelect={onSelect}
              />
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
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        aria-current={selected ? "page" : undefined}
        className={rowClass(selected)}
        style={{ paddingLeft: `${8 + depth * 14 + 16}px` }}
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
        <span className="min-w-0 flex-1 truncate">{node.title}</span>
        {node.kind === "scene" && words > 0 && (
          <span className="shrink-0 text-[12px] tabular-nums text-graphite">{words.toLocaleString()}</span>
        )}
      </button>
    </li>
  );
}
