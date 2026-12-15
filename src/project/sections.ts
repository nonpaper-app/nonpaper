import type { BinderNode } from "../data/sample";

/**
 * Section types: what an item is in the book (a part, a chapter, a scene, or a type of the writer's own)
 * and how the layout treats it. The list is kept with the print layout, so it is the project's.
 */

/** How the title of a type is set, and whether its text opens a block of its own. */
export type SectionLevel = "part" | "chapter" | "scene";
export const sectionLevels: SectionLevel[] = ["part", "chapter", "scene"];

export interface SectionType {
  /** "part", "chapter" and "scene" are always there; the writer's own have other ids. */
  id: string;
  /** Empty for the three every project has: their names come from the interface's language. */
  name?: string;
  like: SectionLevel;
  /** Choices the writer did not make are unset: the layout decides, as it does without section types. */
  title?: boolean;
  /** Starts a new page. */
  page?: boolean;
  /** The mark before it when it does not open a page; "" is a blank line. */
  separator?: string;
}

const builtIn: SectionType[] = sectionLevels.map((id) => ({ id, like: id }));
export const isBuiltInSection = (id: string) => builtIn.some((b) => b.id === id);

/** Every type of the project: the three it always has, with the writer's choices, then the writer's own. */
export const sectionTypesOf = (saved: SectionType[] = []): SectionType[] => [
  ...builtIn.map((b) => ({ ...b, ...saved.find((s) => s.id === b.id), like: b.like })),
  ...saved.filter((s) => !isBuiltInSection(s.id)),
];

const inBook = (n: BinderNode) => n.compile !== false;
/** Whether an item puts anything but pages around the book into it. */
const tells = (n: BinderNode): boolean => inBook(n) && !n.matter && (n.kind === "scene" || (n.kind === "folder" && (!n.children?.length || n.children.some(tells))));

/** The type an item has when the writer chose none: a folder that holds only folders is a part. */
export function autoSection(n: BinderNode): SectionLevel {
  if (n.kind !== "folder") return "scene";
  const inside = (n.children ?? []).filter(tells);
  return inside.length && inside.every((c) => c.kind === "folder") ? "part" : "chapter";
}

/** The type of an item; one that was removed from the list counts as not chosen. */
export function sectionTypeOf(n: BinderNode, types: SectionType[]): SectionType {
  const all = sectionTypesOf(types);
  return all.find((t) => t.id === n.sectionType) ?? all.find((t) => t.id === autoSection(n))!;
}
