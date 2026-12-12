import { describe, expect, it } from "vitest";
import { isNewer } from "./updates";

describe("update notices", () => {
  it("compares versions as numbers, not text", () => {
    expect(isNewer("0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("v0.10.0", "0.9.3")).toBe(true);
    expect(isNewer("1.0.0", "0.99.99")).toBe(true);
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
    expect(isNewer("0.1.0", "0.2.0")).toBe(false);
  });
  it("never offers a pre-release", () => {
    expect(isNewer("0.3.0-beta.1", "0.2.0")).toBe(false);
  });
});
