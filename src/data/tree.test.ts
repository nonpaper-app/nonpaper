import { describe, expect, it } from "vitest";
import type { BinderNode } from "./sample";
import { canMove, copyNode, findNode, insertNode, lastFolder, moveNode, nextSibling, pathTo, relocate, removeNode, sortChildren, ungroup } from "./tree";

const book = (): BinderNode[] => [
  {
    id: "p1",
    kind: "folder",
    title: "Parte prima",
    children: [
      { id: "c1", kind: "folder", title: "Capitolo 1", children: [{ id: "s1", kind: "scene", title: "Il molo" }, { id: "s2", kind: "scene", title: "La tabaccheria" }] },
      { id: "c2", kind: "folder", title: "Capitolo 2", children: [{ id: "s3", kind: "scene", title: "La notte" }] },
    ],
  },
];
const ids = (nodes: BinderNode[]): string[] => nodes.flatMap((n) => [n.id, ...ids(n.children ?? [])]);
const scene = (id: string): BinderNode => ({ id, kind: "scene", title: id });

describe("editing the binder", () => {
  it("adds a scene after another, at the end of a chapter, or at the end", () => {
    expect(ids(insertNode(book(), scene("n"), { after: "s1" }))).toEqual(["p1", "c1", "s1", "n", "s2", "c2", "s3"]);
    expect(ids(insertNode(book(), scene("n"), { inside: "c1" }))).toEqual(["p1", "c1", "s1", "s2", "n", "c2", "s3"]);
    expect(ids(insertNode(book(), scene("n"), { end: true })).at(-1)).toBe("n");
    // A place that no longer exists: the node is not lost.
    expect(ids(insertNode(book(), scene("n"), { after: "gone" })).at(-1)).toBe("n");
  });

  it("removes a chapter with its scenes, and says which went", () => {
    const { nodes, removed } = removeNode(book(), "c1");
    expect(ids(nodes)).toEqual(["p1", "c2", "s3"]);
    expect(removed).toEqual(["c1", "s1", "s2"]);
  });

  it("moves a node among its siblings only", () => {
    expect(ids(moveNode(book(), "s2", -1))).toEqual(["p1", "c1", "s2", "s1", "c2", "s3"]);
    expect(ids(moveNode(book(), "s1", -1))).toEqual(ids(book()));
    expect(ids(moveNode(book(), "c2", -1))).toEqual(["p1", "c2", "s3", "c1", "s1", "s2"]);
    expect([canMove(book(), "s1", -1), canMove(book(), "s1", 1), canMove(book(), "s3", 1)]).toEqual([false, true, false]);
  });

  it("finds the folders around a node and the last chapter", () => {
    expect(pathTo(book(), "s2")!.map((n) => n.id)).toEqual(["p1", "c1"]);
    expect(pathTo(book(), "nope")).toBeNull();
    expect(lastFolder(book())!.id).toBe("c2");
    expect(lastFolder([scene("x")])).toBeUndefined();
  });

  it("drags a scene into another chapter, before a scene, and never a folder into itself", () => {
    expect(ids(relocate(book(), "s1", { inside: "c2" }))).toEqual(["p1", "c1", "s2", "c2", "s3", "s1"]);
    expect(ids(relocate(book(), "s3", { before: "s1" }))).toEqual(["p1", "c1", "s3", "s1", "s2", "c2"]);
    expect(ids(relocate(book(), "p1", { inside: "c1" }))).toEqual(ids(book()));
    expect(ids(relocate(book(), "c2", { before: "c1" }))).toEqual(["p1", "c2", "s3", "c1", "s1", "s2"]);
  });

  it("copies a chapter with new ids and finds the next sibling", () => {
    const { node, ids: map } = copyNode(book()[0].children![0], (id) => `${id}-copy`);
    expect(ids([node])).toEqual(["c1-copy", "s1-copy", "s2-copy"]);
    expect(map.get("s2")).toBe("s2-copy");
    expect(nextSibling(book(), "s1")?.id).toBe("s2");
    expect(nextSibling(book(), "s2")).toBeUndefined();
  });

  it("ungroups a folder in its place, its own text as a scene, and sorts once", () => {
    expect(ids(ungroup(book(), "c1", false))).toEqual(["p1", "s1", "s2", "c2", "s3"]);
    const kept = ungroup(book(), "c1", true);
    expect(ids(kept)).toEqual(["p1", "c1", "s1", "s2", "c2", "s3"]);
    expect(findNode(kept, "c1")).toMatchObject({ kind: "scene" });
    expect(ids(sortChildren(book(), "c1", (a, b) => b.id.localeCompare(a.id)))).toEqual(["p1", "c1", "s2", "s1", "c2", "s3"]);
  });
});
