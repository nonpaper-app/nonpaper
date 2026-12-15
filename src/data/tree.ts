import type { BinderNode } from "./sample";

/** Editing the binder: pure functions over a section's nodes. */

/** Where a node goes: right before or after a node, at the end of a folder, or at the end of the section. */
export type Place = { after: string } | { before: string } | { inside: string } | { end: true };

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
      if ("before" in at && n.id === at.before) {
        done = true;
        out.push(node);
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

/** The node with this id, anywhere in the tree. */
export function findNode(nodes: BinderNode[], id: string): BinderNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = n.children && findNode(n.children, id);
    if (found) return found;
  }
  return undefined;
}

/**
 * Moves a node (with what it holds) to a new place in the same tree, as when it is dragged in the binder.
 * A folder cannot go inside itself or its own children: then nothing changes.
 */
export function relocate(nodes: BinderNode[], id: string, at: Place): BinderNode[] {
  const node = findNode(nodes, id);
  const target = "after" in at ? at.after : "before" in at ? at.before : "inside" in at ? at.inside : null;
  if (!node || target === id || (target && findNode(node.children ?? [], target))) return nodes;
  return insertNode(removeNode(nodes, id).nodes, node, at);
}

/** The siblings right after a node, for "merge with the next". */
export function nextSibling(nodes: BinderNode[], id: string): BinderNode | undefined {
  const parent = pathTo(nodes, id)?.at(-1);
  const siblings = parent ? (parent.children ?? []) : nodes;
  const i = siblings.findIndex((n) => n.id === id);
  return i >= 0 ? siblings[i + 1] : undefined;
}

/** A folder gone, with what it held in its place. A folder with a text of its own leaves it as a scene. */
export function ungroup(nodes: BinderNode[], id: string, hasText: boolean): BinderNode[] {
  return nodes.flatMap((n) => {
    if (n.id !== id) return [n.children ? { ...n, children: ungroup(n.children, id, hasText) } : n];
    const { children = [], ...own } = n;
    return [...(hasText ? [{ ...own, kind: "scene" as const }] : []), ...children];
  });
}

/** What a folder holds (or the whole section, with a null id) put in order, once; what is deeper stays as it is. */
export function sortChildren(nodes: BinderNode[], id: string | null, compare: (a: BinderNode, b: BinderNode) => number): BinderNode[] {
  if (id === null) return [...nodes].sort(compare);
  return nodes.map((n) => (!n.children ? n : n.id === id ? { ...n, children: [...n.children].sort(compare) } : { ...n, children: sortChildren(n.children, id, compare) }));
}

/** A copy of a node and everything under it, with new ids; `ids` maps each old id to its new one. */
export function copyNode(node: BinderNode, newId: (old: string) => string): { node: BinderNode; ids: Map<string, string> } {
  const ids = new Map<string, string>();
  const walk = (n: BinderNode): BinderNode => {
    const id = newId(n.id);
    ids.set(n.id, id);
    return { ...n, id, ...(n.children && { children: n.children.map(walk) }) };
  };
  return { node: walk(node), ids };
}
