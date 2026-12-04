import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BaseEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  getBezierPath,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { FileText, MapPin, Plus, User } from "lucide-react";
import type { BinderNode, ConceptMap } from "../data/sample";
import { Menu } from "./Menu";

type CardData = { label?: string; ref?: string };
type ThreadData = { label: string; editing?: boolean };
type CardNode = Node<CardData, "card">;
type ThreadEdge = Edge<ThreadData, "thread">;

// Binder items and the "open" action, shared with the cards without passing them to every node.
const MapContext = createContext<{ items: Map<string, BinderNode>; onOpen: (id: string) => void }>({
  items: new Map(),
  onOpen: () => {},
});

const refIcon = { character: User, place: MapPin, scene: FileText } as const;

function Card({ id, data, selected }: NodeProps<CardNode>) {
  const { t } = useTranslation();
  const { items, onOpen } = useContext(MapContext);
  const { setNodes } = useReactFlow<CardNode, ThreadEdge>();
  const item = data.ref ? items.get(data.ref) : undefined;
  const [editing, setEditing] = useState(!data.ref && !data.label);
  const Icon = item ? (refIcon[item.kind as keyof typeof refIcon] ?? FileText) : null;

  const handles = [Position.Top, Position.Right, Position.Bottom, Position.Left].map((p) => (
    <Handle key={p} id={p} type="source" position={p} className="np-handle" />
  ));

  return (
    <div
      onDoubleClick={() => (item ? onOpen(item.id) : setEditing(true))}
      title={item ? t("concept.open") : undefined}
      className={`min-w-36 max-w-56 rounded-[3px] px-3.5 py-2.5 ${
        item ? "bg-paper" : "bg-[#f4e9a6] text-[#1f2622]"
      } ${selected ? "shadow-[0_0_0_2px_var(--color-pencil-blue)]" : "shadow-[0_0_0_1px_var(--color-rule),0_8px_16px_-12px_rgba(31,38,34,0.6)]"}`}
    >
      {handles}
      {item && Icon ? (
        <div className="flex items-center gap-2 font-book text-[15px] font-medium">
          <Icon size={14} className="shrink-0 text-graphite" aria-hidden />
          {item.title}
        </div>
      ) : editing ? (
        <textarea
          autoFocus
          aria-label={t("concept.ideaLabel")}
          defaultValue={data.label}
          rows={2}
          className="nodrag w-48 resize-none bg-transparent font-book text-[15px] leading-snug focus:outline-none"
          onBlur={(e) => {
            const label = e.target.value.trim() || t("concept.newIdea");
            setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, label } } : n)));
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) (e.target as HTMLTextAreaElement).blur();
          }}
        />
      ) : (
        <p className="font-book text-[15px] leading-snug">{data.label}</p>
      )}
    </div>
  );
}

function Thread({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps<ThreadEdge>) {
  const { t } = useTranslation();
  const { setEdges } = useReactFlow<CardNode, ThreadEdge>();
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const save = (label: string) =>
    setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { label: label.trim(), editing: false } } : e)));

  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={{ stroke: "var(--color-ink)", strokeWidth: 1.25 }} />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: "all" }}
          onDoubleClick={() =>
            setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data!, editing: true } } : e)))
          }
        >
          {data?.editing ? (
            <input
              autoFocus
              aria-label={t("concept.editLabel")}
              placeholder={t("concept.editLabel")}
              defaultValue={data.label}
              onBlur={(e) => save(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-44 rounded-[3px] border border-pencil-blue bg-paper px-2 py-0.5 text-center font-book text-[13.5px] italic focus:outline-none"
            />
          ) : data?.label ? (
            <span className="rounded-[3px] bg-desk/90 px-1.5 py-0.5 font-book text-[13.5px] text-ink italic">
              {data.label}
            </span>
          ) : (
            <span
              className="block size-3 rounded-full border border-graphite/50 bg-paper"
              title={t("concept.editLabel")}
            />
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { card: Card };
const edgeTypes = { thread: Thread };
const marker = { type: MarkerType.ArrowClosed, color: "#1f2622", width: 16, height: 16 };

// Threads leave from the side of the card facing the other one, not always from the top.
function sides(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) > Math.abs(dy) * 1.4) {
    return dx > 0 ? [Position.Right, Position.Left] : [Position.Left, Position.Right];
  }
  return dy > 0 ? [Position.Bottom, Position.Top] : [Position.Top, Position.Bottom];
}

function toFlow(map: ConceptMap) {
  const pos = new Map(map.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  const nodes: CardNode[] = map.nodes.map((n) => ({
    id: n.id,
    type: "card",
    position: { x: n.x, y: n.y },
    data: { label: n.label, ref: n.ref },
  }));
  const edges: ThreadEdge[] = map.edges.map((e) => {
    const [sourceHandle, targetHandle] = sides(pos.get(e.from)!, pos.get(e.to)!);
    return {
      id: e.id,
      source: e.from,
      target: e.to,
      sourceHandle,
      targetHandle,
      type: "thread",
      markerEnd: marker,
      data: { label: e.label },
    };
  });
  return { nodes, edges };
}

function fromFlow(nodes: CardNode[], edges: ThreadEdge[]): ConceptMap {
  return {
    nodes: nodes.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, label: n.data.label, ref: n.data.ref })),
    edges: edges.map((e) => ({ id: e.id, from: e.source, to: e.target, label: e.data?.label ?? "" })),
  };
}

interface Props {
  id: string;
  title: string;
  map: ConceptMap;
  /** Characters, places and scenes that can be put on the map. */
  linkable: BinderNode[];
  onChange: (id: string, map: ConceptMap) => void;
  onOpen: (id: string) => void;
}

function Canvas({ id, title, map, linkable, onChange, onOpen }: Props) {
  const { t } = useTranslation();
  const initial = useMemo(() => toFlow(map), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes, onNodesChange] = useNodesState<CardNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<ThreadEdge>(initial.edges);
  const flow = useReactFlow<CardNode, ThreadEdge>();
  const items = useMemo(() => new Map(linkable.map((n) => [n.id, n])), [linkable]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    onChangeRef.current(id, fromFlow(nodes, edges));
  }, [id, nodes, edges]);

  const onConnect = useCallback(
    (c: Connection) =>
      setEdges((es) =>
        addEdge(
          { ...c, id: `e-${Date.now()}`, type: "thread", markerEnd: marker, data: { label: "", editing: true } },
          es,
        ),
      ),
    [setEdges],
  );

  const center = () => {
    const box = document.querySelector(".np-flow")?.getBoundingClientRect();
    const p = box
      ? flow.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
      : { x: 0, y: 0 };
    return { x: p.x - 80 + Math.random() * 60, y: p.y - 30 + Math.random() * 60 };
  };

  const addIdea = () =>
    setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: "card", position: center(), data: {} }]);

  const present = new Set(nodes.map((n) => n.data.ref).filter(Boolean));
  const addItem = (ref: string) =>
    setNodes((ns) => [...ns, { id: `n-${Date.now()}`, type: "card", position: center(), data: { ref } }]);

  return (
    <MapContext.Provider value={{ items, onOpen }}>
      <div className="flex h-full flex-col px-6 pt-5 pb-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-display text-[24px] font-medium">{title}</h1>
          <p className="max-w-[60ch] text-[12.5px] text-graphite">{t("concept.hint")}</p>
        </div>
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={addIdea}
            className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-[13px] hover:border-graphite"
          >
            <Plus size={14} aria-hidden />
            {t("concept.addIdea")}
          </button>
          <Menu
            label={t("concept.addItem")}
            align="left"
            triggerClassName="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-[13px] hover:border-graphite aria-expanded:border-graphite"
            trigger={
              <>
                <Plus size={14} aria-hidden />
                {t("concept.addItem").replace("…", "")}
              </>
            }
          >
            {(close) =>
              (["character", "place", "scene"] as const).map((kind) => {
                const group = linkable.filter((n) => n.kind === kind && !present.has(n.id));
                if (!group.length) return null;
                const Icon = refIcon[kind];
                return (
                  <div key={kind} className="py-0.5">
                    <p className="px-2 pt-1 pb-0.5 text-[12px] font-semibold text-graphite">{t(`concept.groups.${kind}`)}</p>
                    {group.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          addItem(n.id);
                          close();
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13.5px] hover:bg-desk-deep focus-visible:bg-desk-deep"
                      >
                        <Icon size={14} className="text-graphite" aria-hidden />
                        {n.title}
                      </button>
                    ))}
                  </div>
                );
              })
            }
          </Menu>
        </div>
        <div className="np-flow min-h-0 flex-1 overflow-hidden rounded-[3px] bg-paper shadow-[0_0_0_1px_var(--color-rule)]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={["Backspace", "Delete"]}
            fitView
            forceColorMode={document.documentElement.dataset.theme === "notturno" ? "dark" : "light"}
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#c9d0ca" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>
    </MapContext.Provider>
  );
}

export function ConceptMapView(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
