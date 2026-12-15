// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import i18n from "../i18n";
import type { SectionType } from "../project/sections";
import { PlaceholdersList, SectionsEditor } from "./LayoutEditor";

it("section types: the list keeps only what the writer chose, and every string has its words", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const div = document.createElement("div");
  document.body.append(div);
  const root = createRoot(div);
  let saved: SectionType[] = [];
  const draw = () =>
    act(async () =>
      root.render(
        <>
          <SectionsEditor value={saved} onChange={(s) => (saved = s)} />
          <PlaceholdersList />
        </>,
      ),
    );
  /** Presses a choice of one type: its group, then the option, by their order. */
  const press = async (type: number, group: number, option: number) => {
    const groups = div.querySelectorAll("details")[type].querySelectorAll("[role=radiogroup]");
    await act(async () => groups[group].querySelectorAll<HTMLElement>("[role=radio]")[option].click());
    await draw();
  };
  await i18n.changeLanguage("it");
  await draw();
  expect(div.textContent).not.toMatch(/(sections|placeholders|layout)\.\w/);
  await press(1, 0, 2);
  expect(saved).toEqual([{ id: "chapter", like: "chapter", title: false }]);
  await press(1, 0, 0);
  expect(saved).toEqual([]);
  const add = [...div.querySelectorAll("button")].find((b) => b.textContent === i18n.t("sections.add"))!;
  await act(async () => add.click());
  await draw();
  expect(saved).toMatchObject([{ name: "Nuovo tipo", like: "scene" }]);
  await press(3, 0, 1);
  await press(3, 2, 1);
  expect(saved).toMatchObject([{ like: "chapter", page: true }]);
});
