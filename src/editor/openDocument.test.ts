// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { expect, it } from "vitest";
import { openDocument } from "./openDocument";

it("undo never brings the text of one scene into another", () => {
  const editor = new Editor({ extensions: [StarterKit], content: "<p>first</p>" });
  editor.commands.insertContentAt(1, "the ");
  openDocument(editor, "<p>second</p>");
  editor.commands.undo();
  expect(editor.getHTML()).toBe("<p>second</p>");
  editor.commands.insertContentAt(1, "my ");
  editor.commands.undo();
  expect(editor.getHTML()).toBe("<p>second</p>");
  editor.destroy();
});
