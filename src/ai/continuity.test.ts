import { describe, expect, it } from "vitest";
import { ageOn, candidates, type Fact } from "./continuity";
import { mergePeople } from "./characters";

const fact = (docId: string, attribute: Fact["attribute"], value: string): Fact => ({ docId, who: "Caterina", attribute, value, quote: value });

describe("continuity candidates", () => {
  it("compares clear-cut facts across scenes", () => {
    const groups = candidates([fact("a", "eyes", "verdi"), fact("b", "eyes", "azzurri")], ["Caterina"]);
    expect(groups).toHaveLength(1);
  });

  it("leaves out facts that change with wording, and facts from one scene only", () => {
    expect(candidates([fact("a", "home", "via del Teatro Romano"), fact("b", "home", "Trieste")], ["Caterina"])).toHaveLength(0);
    expect(candidates([fact("a", "eyes", "verdi"), fact("a", "eyes", "azzurri")], ["Caterina"])).toHaveLength(0);
  });

  it("computes ages from birth date and scene date", () => {
    expect(ageOn("1895-09-02", "1923-02")?.[0]).toBe(27);
  });
});

describe("character proposals", () => {
  const answer = (people: unknown[]) => JSON.stringify({ people });

  it("keeps proper names only and counts each scene once", () => {
    const out = mergePeople(
      [
        { docId: "a", text: "Un uomo entrò. Nino rise.", answer: answer([{ name: "un uomo" }, { name: "Nino" }, { name: "Nino" }]) },
        { docId: "b", text: "Nino partì.", answer: answer([{ name: "Nino" }]) },
      ],
      [],
    );
    expect(out.map((p) => p.name)).toEqual(["Nino"]);
    expect(out[0].scenes).toBe(2);
  });
});
