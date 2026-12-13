import type { BinderNode } from "./sample";

/** Editing the binder: pure functions over a section's nodes. */

/** Where a new node goes: right after a node, at the end of a folder, or at the end of the section. */
export type Place = { after: string } | { inside: string } | { end: true };

export function insertNode(nodes: BinderNode[], node: BinderNode, at: Place): BinderNode[] {
  if ("end" in at) return [...nodes, node];
  let done = false;
  const walk = (list: BinderNode[]): BinderNode[] => {
    const out: BinderNode[] = [];
    for (const n of list) {
      if ("inside" in at && n.id === at.inside) {
        done = true;
        out.push({ ...n, children: [...(n.children ?? []), node] });
        continue;
      }
      out.push(n.children ? { ...n, children: walk(n.children) } : n);
      if ("after" in at && n.id === at.after) {
        done = true;
        out.push(node);
      }
    }
    return out;
  };
  const result = walk(nodes);
  return done ? result : [...nodes, node];
}

/** The node and everything under it, gone; with the ids that went, so their documents can go too. */
export function removeNode(nodes: BinderNode[], id: string): { nodes: BinderNode[]; removed: string[] } {
  const removed: string[] = [];
  const collect = (n: BinderNode) => {
    removed.push(n.id);
    n.children?.forEach(collect);
  };
  const walk = (list: BinderNode[]): BinderNode[] =>
    list.flatMap((n) => {
      if (n.id === id) {
        collect(n);
        return [];
      }
      return n.children ? [{ ...n, children: walk(n.children) }] : [n];
    });
  return { nodes: walk(nodes), removed };
}

/** Moves a node one place up or down among its siblings. */
export function moveNode(nodes: BinderNode[], id: string, by: -1 | 1): BinderNode[] {
  const i = nodes.findIndex((n) => n.id === id);
  if (i >= 0) {
    const j = i + by;
    if (j < 0 || j >= nodes.length) return nodes;
    const out = [...nodes];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  }
  return nodes.map((n) => (n.children ? { ...n, children: moveNode(n.children, id, by) } : n));
}

/** The folders that contain a node, outermost first; null when it is not in these nodes. */
export function pathTo(nodes: BinderNode[], id: string): BinderNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return [];
    if (n.children) {
      const p = pathTo(n.children, id);
      if (p) return [n, ...p];
    }
  }
  return null;
}

/** Whether a node can move up (-1) or down (1) among its siblings. */
export function canMove(nodes: BinderNode[], id: string, by: -1 | 1): boolean {
  const parent = pathTo(nodes, id)?.at(-1);
  const siblings = parent ? parent.children ?? [] : nodes;
  const i = siblings.findIndex((n) => n.id === id);
  return i >= 0 && i + by >= 0 && i + by < siblings.length;
}

/** The last folder at the bottom of the tree (the last chapter), where a new scene goes by default. */
export function lastFolder(nodes: BinderNode[]): BinderNode | undefined {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.kind === "folder") return lastFolder(n.children ?? []) ?? n;
  }
  return undefined;
}
