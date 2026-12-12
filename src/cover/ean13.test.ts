import { describe, expect, it } from "vitest";
import { ean13Modules } from "./ean13";

describe("EAN-13", () => {
  it("encodes 9780306406157 as in the GS1 tables", () => {
    const m = ean13Modules("9780306406157");
    expect(m).toHaveLength(95);
    expect(m.slice(0, 3)).toBe("101");
    expect(m.slice(45, 50)).toBe("01010");
    // First digit 9: left parity ABBABA. Digit 7 in set A, 8 in set B.
    expect(m.slice(3, 10)).toBe("0111011");
    expect(m.slice(10, 17)).toBe("0001001");
    // Right side, set C: 4 0 6 1 5 7.
    expect(m.slice(50, 92)).toBe("1011100" + "1110010" + "1010000" + "1100110" + "1001110" + "1000100");
  });
});
