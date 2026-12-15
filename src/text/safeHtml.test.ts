// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { safeHtml } from "./safeHtml";

describe("safeHtml", () => {
  it("keeps the text and its marks", () => {
    const html = '<h2>Uno</h2><p style="text-align: center">Due <strong>tre</strong> <a href="https://example.org">qui</a></p><img src="data:image/png;base64,AA" alt="x">';
    expect(safeHtml(html)).toBe(html);
  });
  it("drops what could run or call home", () => {
    const out = safeHtml('<p onclick="x()">a</p><script>x()</script><img src="x" onerror="x()"><img src="https://evil.example/p.png"><a href="java\nscript:x()">b</a><iframe src="https://x"></iframe>');
    expect(out).toBe("<p>a</p><img><img><a>b</a>");
  });
});
