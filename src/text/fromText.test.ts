import { expect, it } from "vitest";
import { fromText } from "./fromText";

it("takes a title and a synopsis from the first words", () => {
  expect(fromText("  \n")).toBeNull();
  expect(fromText("La bora arrivò. Caterina la sentì.\nPoi uscì.")).toEqual({ title: "La bora arrivò", synopsis: "La bora arrivò. Caterina la sentì. Poi uscì." });
  const long = fromText("parola ".repeat(200))!;
  expect(long.title.length).toBeLessThanOrEqual(60);
  expect(long.title.endsWith("parola")).toBe(true);
  expect(long.synopsis.length).toBeLessThanOrEqual(300);
});
