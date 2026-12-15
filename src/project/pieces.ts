import type { BinderNode, Section } from "../data/sample";
import type { ProjectData } from "./format";

/**
 * Taking part of a project elsewhere (a template, another project): the items get ids of their own, and
 * everything kept by id (texts, notes, boards, shots, versions) follows them.
 */

export type Content = Pick<ProjectData, "docs" | "notes" | "postits" | "drawings" | "conceptMaps" | "highlights" | "storyboards" | "media" | "versions">;

export const flattenNodes = (nodes: BinderNode[]): BinderNode[] => nodes.flatMap((n) => [n, ...flattenNodes(n.children ?? [])]);

let serial = 0;
/** An id no other item has, of the same kind as the old one ("sc-…"). */
const freshId = (old: string) => `${/^[a-z]+/i.exec(old)?.[0] ?? "it"}-${Date.now().toString(36)}${(serial++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The same items and their content under new ids. Links to items that are not among them are dropped. */
export function renew(sections: Section[], content: Content): { sections: Section[]; content: Content } {
  const ids = new Map(flattenNodes(sections.flatMap((s) => s.nodes)).map((n) => [n.id, freshId(n.id)]));
  const node = (n: BinderNode): BinderNode => {
    const { trashedFrom: _a, trashedIn: _b, placeId, related, children, ...rest } = n;
    void _a, _b;
    const links = related?.flatMap((id) => ids.get(id) ?? []);
    return {
      ...rest,
      id: ids.get(n.id)!,
      ...(placeId && ids.has(placeId) && { placeId: ids.get(placeId) }),
      ...(links?.length && { related: links }),
      ...(children && { children: children.map(node) }),
    };
  };
  const move = <T>(r: Record<string, T>, each: (v: T) => T = (v) => v): Record<string, T> =>
    Object.fromEntries([...ids].flatMap(([from, to]) => (r[from] === undefined ? [] : [[to, each(r[from])]])));
  return {
    sections: sections.map((s) => ({ ...s, nodes: s.nodes.map(node) })),
    content: {
      docs: move(content.docs),
      notes: move(content.notes),
      // Voice notes and storyboard photos are files named after these ids.
      postits: move(content.postits, (l) =>
        l.map(({ video, ...p }) => {
          // A video note may point at a file in Materials.
          const file = video?.startsWith("media:") ? ids.get(video.slice(6)) : undefined;
          const kept = video?.startsWith("media:") ? file && `media:${file}` : video;
          return { ...p, id: freshId(p.id), ...(kept && { video: kept }) };
        }),
      ),
      drawings: move(content.drawings),
      conceptMaps: move(content.conceptMaps),
      highlights: move(content.highlights),
      storyboards: move(content.storyboards, (l) => l.map((s) => ({ ...s, id: freshId(s.id) }))),
      media: move(content.media),
      versions: move(content.versions),
    },
  };
}

export const emptyContent = (): Content => ({ docs: {}, notes: {}, postits: {}, drawings: {}, conceptMaps: {}, highlights: {}, storyboards: {}, media: {}, versions: {} });
