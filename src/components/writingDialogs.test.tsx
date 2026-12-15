// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import "../i18n";
import { startOwn } from "../screenplay/own";
import { ScriptFormatDialog } from "./ScriptFormatDialog";
import { TemplatesDialog } from "./TemplatesDialog";
import { wordAt, WritingTools, toolTabs } from "./WritingTools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let done = () => {};
const show = async (ui: React.ReactNode) => {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  await act(async () => root.render(ui));
  done = () => (act(() => root.unmount()), box.remove());
  return box;
};
afterEach(() => done());

it("opens every writing tool, the template picker and the script format editor", async () => {
  vi.stubGlobal("fetch", async () => ({ ok: false, status: 404 }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const timer = { session: null, left: 0, done: false, written: 0, start() {}, pause() {}, resume() {}, stop() {} };
  for (const tab of toolTabs) {
    const box = await show(<WritingTools tab={tab} onTab={() => {}} onClose={() => {}} editor={null} editable={false} lang="it" storyYear={1923} taken={[]} onCharacter={() => {}} openText="" manuscriptText={() => ["La bora e la bora"]} timer={timer} />);
    expect(box.textContent, tab).not.toMatch(/writingTools\./);
    if (tab === "words") expect(box.textContent).toContain("bora2");
    if (tab === "names") expect(box.querySelectorAll("li")).toHaveLength(12);
    done();
  }
  for (const mode of ["new", "save"] as const) {
    const box = await show(<TemplatesDialog mode={mode} title="Prova" onCreate={async () => {}} onMake={async () => null as never} onClose={() => {}} />);
    expect(box.textContent).not.toMatch(/templates\./);
    if (mode === "new") expect(box.querySelectorAll("[role=radio]")).toHaveLength(7);
    done();
  }
  const onChange = vi.fn();
  const own = startOwn("comic", "Mio", "o1");
  const box = await show(<ScriptFormatDialog list={[own]} active="o1" base="comic" onChange={onChange} onClose={() => {}} />);
  box.querySelector("style")!.textContent = "";
  expect(box.textContent).not.toMatch(/ownScript\.|screenplay\./);
  await act(async () => (box.querySelector("[aria-label$='Grassetto'],[aria-label$='Bold']") as HTMLElement).click());
  expect(onChange.mock.calls[0][0][0].elements.heading.bold).toBeUndefined();
});

it("finds the word the cursor is in, or the selected one", () => {
  const editor = new Editor({ extensions: [StarterKit], content: "<p>La bora, <strong>per</strong>ché soffia.</p>" });
  editor.commands.setTextSelection(6);
  expect(wordAt(editor)).toEqual({ word: "bora", from: 4, to: 8 });
  editor.commands.setTextSelection(12);
  expect(wordAt(editor)?.word).toBe("perché");
  editor.commands.setTextSelection({ from: 3, to: 9 });
  expect(wordAt(editor)?.word).toBe("bora,");
  editor.destroy();
});
