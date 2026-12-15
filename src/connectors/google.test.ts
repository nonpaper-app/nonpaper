import { describe, expect, it } from "vitest";
import { bridgeUrl, DOCX, GOOGLE_DOC, readBridgeReply, uploadBody } from "./google";

describe("Google Drive", () => {
  it("builds a multipart body Drive turns into a Google Doc", () => {
    const docx = new Uint8Array([0x50, 0x4b, 3, 4, 0, 255]);
    const body = uploadBody("Il faro «bozza»", docx, "b0und");
    const text = new TextDecoder().decode(body);
    expect(text.startsWith("--b0und\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n")).toBe(true);
    expect(text).toContain(JSON.stringify({ name: "Il faro «bozza»", mimeType: GOOGLE_DOC }));
    expect(text).toContain(`--b0und\r\nContent-Type: ${DOCX}\r\n\r\n`);
    expect(text.endsWith("\r\n--b0und--\r\n")).toBe(true);
    // The Word file's bytes are copied as they are, not as text.
    const at = body.findIndex((_, i) => body[i] === 0x50 && body[i + 1] === 0x4b && body[i + 5] === 255);
    expect([...body.slice(at, at + docx.length)]).toEqual([...docx]);
  });

  it("sends the desktop app to the web app with a one-time port and state", () => {
    const u = new URL(bridgeUrl("pick", 51234, "abc-123-state-xyz", "it"));
    expect(u.searchParams.get("connect")).toBe("google");
    expect(u.searchParams.get("action")).toBe("pick");
    expect(u.searchParams.get("port")).toBe("51234");
    expect(u.searchParams.get("lang")).toBe("it");
  });

  it("reads the website's reply and refuses one for another request", () => {
    const q = new URLSearchParams({ state: "s1", token: "ya29.x", expires: "3599", id: "doc1", name: "Racconto", mime: GOOGLE_DOC });
    const r = readBridgeReply(q.toString(), "s1");
    expect(r).not.toBe("cancelled");
    if (r === "cancelled") return;
    expect(r.token.token).toBe("ya29.x");
    expect(r.token.expires).toBeGreaterThan(Date.now() + 3500_000);
    expect(r.picked).toEqual({ id: "doc1", name: "Racconto", mimeType: GOOGLE_DOC });
    expect(readBridgeReply("state=s1&cancel=1", "s1")).toBe("cancelled");
    expect(() => readBridgeReply(q.toString(), "other")).toThrow();
    expect(() => readBridgeReply("state=s1", "s1")).toThrow();
    const tokenOnly = readBridgeReply("state=s1&token=t", "s1");
    expect(tokenOnly !== "cancelled" && tokenOnly.picked).toBeUndefined();
  });
});
