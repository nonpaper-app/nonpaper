import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle, Printer } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { fileName } from "../export/source";
import { useLists } from "../project/lists";
import { printPdf } from "../publish/handoff";
import { outlineColumns } from "./Outliner";

/** What each column of the outline takes of the page's width; the rest take one share. */
const shares: Record<string, number> = { synopsis: 4, keywords: 1.6, when: 1.4, words: 0.8, target: 0.8, book: 0.7 };

interface Props {
  title: string;
  /** What the board shows: the items inside the open folder. */
  nodes: BinderNode[];
  mode: "cards" | "outline";
  wordsOf: (n: BinderNode) => number;
  /** The outline's columns that are switched on. */
  columns?: readonly string[];
}

/** Prints the cards (eight a page, to cut out) or the outline (a table). */
export function PrintBoard({ title, nodes, mode, wordsOf, columns: chosen = [] }: Props) {
  const { t, i18n } = useTranslation();
  const { keywords, fields, status, label } = useLists();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const url = useRef<string | null>(null);
  useEffect(() => () => void (url.current && URL.revokeObjectURL(url.current)), []);
  const nf = new Intl.NumberFormat(i18n.language);

  // In the order of the screen, whichever was switched on first.
  const columns = [...outlineColumns, ...fields.map((f) => `field:${f.id}`)].filter((c) => chosen.includes(c));

  const cell = (n: BinderNode, c: string): string => {
    switch (c) {
      case "synopsis":
        return n.synopsis ?? "";
      case "status":
        return status(n.status)?.name ?? "";
      case "label":
        return label(n.label)?.name ?? "";
      case "keywords":
        return keywords.filter((k) => n.keywords?.includes(k.id)).map((k) => k.name).join(", ");
      case "words":
        return nf.format(wordsOf(n));
      case "target":
        return n.target ? nf.format(n.target) : "";
      case "when":
        return n.when?.replace("T", " ") ?? "";
      case "book":
        return t(n.compile === false ? "printBoard.no" : "printBoard.yes");
      default: {
        // One of the writer's own fields: "field:<id>".
        const id = c.replace(/^field:/, "");
        const value = n.fields?.[id] ?? "";
        return fields.find((f) => f.id === id)?.type === "check" ? (value === "yes" ? t("printBoard.yes") : "") : value;
      }
    }
  };
  const columnName = (c: string) => fields.find((f) => f.id === c.replace(/^field:/, ""))?.name ?? t(`outline.columns.${c}`);

  const build = async (): Promise<Uint8Array> => {
    const { cardsPdf, outlinePdf } = await import("../export/boardPdf");
    const paper = i18n.language.startsWith("it") ? "a4" : "letter";
    if (mode === "cards")
      return cardsPdf(
        title,
        i18n.language,
        nodes.map((n, i) => ({
          number: String(i + 1),
          title: n.title,
          synopsis: n.synopsis ?? "",
          foot: [status(n.status)?.name, label(n.label)?.name, t("printBoard.words", { count: wordsOf(n) })].filter(Boolean).join(", "),
          ...(label(n.label)?.color && { color: label(n.label)!.color }),
        })),
        paper,
      );
    const rows: { depth: number; folder: boolean; cells: string[] }[] = [];
    const walk = (list: BinderNode[], depth: number) => {
      for (const n of list) {
        rows.push({ depth, folder: n.kind === "folder", cells: [n.title, ...columns.map((c) => cell(n, c))] });
        walk(n.children ?? [], depth + 1);
      }
    };
    walk(nodes, 0);
    return outlinePdf(title, i18n.language, [{ name: t("outline.title"), share: 2.4 }, ...columns.map((c) => ({ name: columnName(c), share: shares[c] ?? 1.1, right: c === "words" || c === "target" }))], rows, paper);
  };

  const print = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const blob = new Blob([(await build()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
      const f = frame.current;
      if (!f) return;
      // The browser prints a PDF from a frame that shows it.
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(blob);
      const loaded = new Promise<void>((ok) => f.addEventListener("load", () => ok(), { once: true }));
      f.src = url.current;
      await Promise.race([loaded, new Promise((ok) => window.setTimeout(ok, 4000))]);
      await printPdf(blob, fileName(title, "pdf"), f);
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void print()}
        disabled={busy || !nodes.length}
        title={t(failed ? "printBoard.failed" : mode === "cards" ? "printBoard.cards" : "printBoard.outline")}
        aria-label={t(mode === "cards" ? "printBoard.cards" : "printBoard.outline")}
        className={`rounded-md p-1.5 hover:bg-desk-deep disabled:opacity-40 ${failed ? "text-pencil-red" : "text-graphite hover:text-ink"}`}
      >
        {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Printer size={15} aria-hidden />}
      </button>
      {failed && <span role="alert" className="sr-only">{t("printBoard.failed")}</span>}
      <iframe ref={frame} title={t("printBoard.frame")} aria-hidden tabIndex={-1} className="pointer-events-none fixed right-0 bottom-0 size-px border-0 opacity-0" />
    </>
  );
}
