import type { Editor } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";

/**
 * Puts another document in the editor, with an undo history of its own. Without a fresh state, ⌘Z in
 * the new document would bring back the text of the one before, and it would be saved in its place.
 */
export function openDocument(editor: Editor, html: string) {
  editor.commands.setContent(html, { emitUpdate: false });
  const { doc, plugins } = editor.state;
  editor.view.updateState(EditorState.create({ doc, plugins }));
}
