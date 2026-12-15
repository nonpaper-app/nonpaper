import { Extension, type Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { RevisionColour } from "../screenplay/elements";
import { completionPlugin } from "./completion";
import { takePlainPaste } from "./formatClipboard";
import { pageViewPlugin } from "./pageView";
import { Tab } from "./tabs";

export interface ToolsOptions {
  /** The manuscript's language, for quotation marks, dates and case. */
  language: () => string;
  /** Names and words to complete, the most likely first. */
  words: () => string[];
  /** Height over width of the printed text block, for the page view. */
  pageRatio: () => number;
  /** Revision colours: the one new text gets, and how to change it. Without it, the menu does not offer them. */
  revision?: { now: () => RevisionColour | null; set: (c: RevisionColour | null) => void };
}

/**
 * Every writing tool that lives in the editor, in one extension: tabs, page view, completion, plain paste.
 * Each editor of the window (the page, the one beside it) gets its own with the same options.
 */
export const EditorTools = Extension.create<ToolsOptions>({
  name: "editorTools",
  // Before the keys of lists and tables: Tab takes a suggestion first.
  priority: 1100,
  addOptions: () => ({ language: () => "it", words: () => [], pageRatio: () => 1.54 }),
  addExtensions: () => [Tab],
  addProseMirrorPlugins() {
    const { words, pageRatio } = this.options;
    return [
      completionPlugin(words),
      pageViewPlugin(pageRatio),
      new Plugin({ props: { handlePaste: (view, event) => takePlainPaste(view, event) } }),
    ];
  },
});

/** The options an editor was made with. */
export const toolsOf = (editor: Editor): ToolsOptions | undefined =>
  editor.extensionManager.extensions.find((e) => e.name === "editorTools")?.options as ToolsOptions | undefined;

/** The revision colours taken off the selection, or off the whole text: the words stay. */
export function clearRevisions(editor: Editor) {
  const { state, view } = editor;
  const type = state.schema.marks.revision;
  if (!type) return;
  const { from, to, empty } = state.selection;
  view.dispatch(state.tr.removeMark(empty ? 0 : from, empty ? state.doc.content.size : to, type).setMeta("revision", true));
  view.focus();
}
