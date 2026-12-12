/**
 * Word-level diff between two versions of a text (e.g. a snapshot and the current draft).
 * Tokens are words and the runs of spaces/punctuation between them, so the "same" and
 * "del" parts join back into `a` and the "same" and "add" parts join back into `b`.
 */

export type Part = { op: "same" | "add" | "del"; text: string };

/**
 * Beyond this many token edits the changed middle is shown as one del + one add: a rewrite
 * that large reads better as a block, and it bounds time (O((N+M)·D)) and memory (O(D²)).
 */
const MAX_EDITS = 2000;

const TOKEN = /[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+/gu;
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function tokenize(s: string): string[] {
  return s.match(TOKEN) ?? [];
}

/**
 * Myers' O(ND) shortest edit script between two id sequences. Returns the ops from the
 * start, or null when more than `maxD` edits are needed.
 */
function myers(a: Int32Array, b: Int32Array, maxD: number): ("same" | "add" | "del")[] | null {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = []; // trace[d][k + d] = furthest x on diagonal k after d edits
  let found = -1;
  outer: for (let d = 0; d <= Math.min(max, maxD); d++) {
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x >= n && y >= m) {
        trace.push(v.slice(off - d, off + d + 1));
        found = d;
        break outer;
      }
    }
    trace.push(v.slice(off - d, off + d + 1));
  }
  if (found < 0) return null;

  const ops: ("same" | "add" | "del")[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const prev = trace[d - 1];
    const get = (k: number) => prev[k + d - 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && get(k - 1) < get(k + 1)) ? k + 1 : k - 1;
    const prevX = get(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push("same");
      x--;
      y--;
    }
    ops.push(x === prevX ? "add" : "del");
    x = prevX;
    y = prevY;
  }
  while (x > 0 && y > 0) {
    ops.push("same");
    x--;
    y--;
  }
  return ops.reverse();
}

/** Collects parts, merging neighbours and putting all deletions before additions in a change. */
class PartBuilder {
  parts: Part[] = [];
  private del = "";
  private add = "";
  same(text: string) {
    if (!text) return;
    this.flush();
    const last = this.parts[this.parts.length - 1];
    if (last?.op === "same") last.text += text;
    else this.parts.push({ op: "same", text });
  }
  change(op: "add" | "del", text: string) {
    if (op === "add") this.add += text;
    else this.del += text;
  }
  flush() {
    if (this.del) this.parts.push({ op: "del", text: this.del });
    if (this.add) this.parts.push({ op: "add", text: this.add });
    this.del = "";
    this.add = "";
  }
}

/** Word-level diff of `a` (old) against `b` (new). */
export function diffWords(a: string, b: string): Part[] {
  const ta = tokenize(a);
  const tb = tokenize(b);
  let pre = 0;
  while (pre < ta.length && pre < tb.length && ta[pre] === tb[pre]) pre++;
  let suf = 0;
  while (suf < ta.length - pre && suf < tb.length - pre && ta[ta.length - 1 - suf] === tb[tb.length - 1 - suf]) suf++;

  const out = new PartBuilder();
  out.same(ta.slice(0, pre).join(""));
  const midA = ta.slice(pre, ta.length - suf);
  const midB = tb.slice(pre, tb.length - suf);

  // Intern tokens so the inner loop compares integers.
  const ids = new Map<string, number>();
  const intern = (t: string) => {
    let id = ids.get(t);
    if (id === undefined) ids.set(t, (id = ids.size));
    return id;
  };
  const ia = Int32Array.from(midA, intern);
  const ib = Int32Array.from(midB, intern);
  const ops = myers(ia, ib, MAX_EDITS);

  if (!ops) {
    out.change("del", midA.join(""));
    out.change("add", midB.join(""));
  } else {
    let i = 0;
    let j = 0;
    for (const op of ops) {
      if (op === "same") {
        out.same(midA[i++]);
        j++;
      } else if (op === "del") out.change("del", midA[i++]);
      else out.change("add", midB[j++]);
    }
  }
  out.same(ta.slice(ta.length - suf).join(""));
  out.flush();
  return out.parts;
}

/** Number of words added and removed in a diff. */
export function diffStats(parts: Part[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const p of parts) {
    const words = p.text.match(WORD)?.length ?? 0;
    if (p.op === "add") added += words;
    else if (p.op === "del") removed += words;
  }
  return { added, removed };
}
