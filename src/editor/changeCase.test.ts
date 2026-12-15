// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vitest";
import { changeCase, toCase } from "./changeCase";

describe("change case", () => {
  it("capitalises words, not what follows an apostrophe", () => {
    expect(toCase("l'ora della BORA", "title", "it")).toBe("L'ora Della Bora");
    expect(toCase("ora", "title", "it", "l")).toBe("ora");
  });
  it("keeps the formatting, also when a letter changes length", () => {
    const editor = new Editor({ extensions: [StarterKit], content: "<p>la <strong>straße</strong> nera</p><p>fuori</p>" });
    editor.commands.setTextSelection({ from: 1, to: 15 });
    changeCase(editor, "upper", "de");
    expect(editor.getHTML()).toBe("<p>LA <strong>STRASSE</strong> NERA</p><p>fuori</p>");
    editor.destroy();
  });
});
