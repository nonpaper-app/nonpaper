import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { TextLayer, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import { ChevronDown, ChevronUp, Highlighter, LoaderCircle, Minus, Plus, Search, Sparkles } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { fold, loadPdf, pageTexts } from "../pdf/pdfjs";
import { Menu } from "./Menu";
import { AiPlanBadge } from "./AiPlanBadge";
import { askPdf } from "../ai/pdf";
import { NoLocalModelError } from "../ai/local";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A highlighted passage: positions are fractions of the page, so they hold at any zoom. */
export interface PdfHighlight {
  id: string;
  page: number;
  text: string;
  rects: Rect[];
}

interface Props {
  node: BinderNode;
  highlights: PdfHighlight[];
  onHighlight: (h: Omit<PdfHighlight, "id">) => void;
  ollamaUrl: string;
  model?: string;
  onSetupAi: () => void;
  onAnswer: (question: string, model: string) => void;
}

/** A research PDF: read it, highlight it (each highlight becomes a note with its page), search it. */
export function PdfView({ node, highlights, onHighlight, ollamaUrl, model, onSetupAi, onAnswer }: Props) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  const [texts, setTexts] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(1);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<{ page: number; text: string; rects: Rect[]; top: number; left: number } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [hit, setHit] = useState(0);

  useEffect(() => {
    let alive = true;
    setPdf(null);
    setTexts([]);
    setError(false);
    loadPdf(node.src!)
      .then(async (doc) => {
        const s: { w: number; h: number }[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const vp = (await doc.getPage(n)).getViewport({ scale: 1 });
          s.push({ w: vp.width, h: vp.height });
        }
        if (!alive) return;
        setSizes(s);
        setPdf(doc);
        const pages = await pageTexts(doc);
        if (alive) setTexts(pages);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [node.src]);

  // Page width: fits the column, then zoom scales it.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !sizes.length) return;
    const measure = () => setFitWidth(Math.min(1.6, (el.clientWidth - 48) / sizes[0].w));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sizes]);
  const scale = fitWidth * zoom;

  const hitPages = useMemo(() => {
    if (!term) return [];
    const f = fold(term);
    return texts.flatMap((tx, i) => (fold(tx.replace(/\n/g, " ")).includes(f) ? [i + 1] : []));
  }, [term, texts]);

  const goTo = (page: number) =>
    scroller.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });

  const search = (dir: 1 | -1) => {
    if (query !== term) {
      setTerm(query);
      setHit(0);
      return;
    }
    if (!hitPages.length) return;
    const next = (hit + dir + hitPages.length) % hitPages.length;
    setHit(next);
    goTo(hitPages[next]);
  };
  useEffect(() => {
    if (hitPages.length) goTo(hitPages[0]);
  }, [hitPages]);

  // Text selection → «Highlight» button.
  const onMouseUp = () => {
    const sel = window.getSelection();
    const text = sel
      ?.toString()
      .replace(/(\p{L})[-\u00AD]\s*\n\s*(\p{Ll})/gu, "$1$2") // «Ca-\nterina» → «Caterina»
      .replace(/\s+/g, " ")
      .trim();
    if (!sel || sel.isCollapsed || !text) return setPending(null);
    const range = sel.getRangeAt(0);
    const pageEl = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>("[data-page]");
    if (!pageEl || !scroller.current) return setPending(null);
    const box = pageEl.getBoundingClientRect();
    const rects = [...range.getClientRects()]
      .filter((r) => r.width > 1 && r.height > 1)
      .map((r) => ({
        x: (r.left - box.left) / box.width,
        y: (r.top - box.top) / box.height,
        w: r.width / box.width,
        h: r.height / box.height,
      }));
    const last = range.getClientRects()[range.getClientRects().length - 1];
    const sc = scroller.current.getBoundingClientRect();
    setPending({
      page: Number(pageEl.dataset.page),
      text,
      rects,
      top: last.bottom - sc.top + scroller.current.scrollTop + 6,
      left: Math.min(last.right - sc.left, sc.width - 180),
    });
  };

  const mine = highlights;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-chrome px-4 py-2">
        <h1 className="mr-auto truncate text-[18px] font-medium">{node.title}</h1>

        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            search(1);
          }}
          className="flex items-center gap-1 rounded-md border border-rule bg-paper px-2 focus-within:border-pencil-blue"
        >
          <Search size={14} className="text-graphite" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("pdf.search")}
            aria-label={t("pdf.search")}
            className="w-36 bg-transparent py-1 text-[13px] focus:outline-none"
          />
          {term && (
            <>
              <span className="text-[12px] whitespace-nowrap text-graphite tabular-nums" aria-live="polite">
                {hitPages.length
                  ? t("pdf.hits", { current: hit + 1, count: hitPages.length, page: hitPages[hit] })
                  : t("pdf.noHits")}
              </span>
              <button type="button" onClick={() => search(-1)} aria-label={t("pdf.prev")} className="p-0.5 text-graphite hover:text-ink">
                <ChevronUp size={14} />
              </button>
              <button type="button" onClick={() => search(1)} aria-label={t("pdf.next")} className="p-0.5 text-graphite hover:text-ink">
                <ChevronDown size={14} />
              </button>
            </>
          )}
        </form>

        <Menu
          label={t("pdf.highlights")}
          triggerClassName="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-graphite hover:bg-desk-deep hover:text-ink aria-expanded:bg-desk-deep"
          trigger={
            <>
              <Highlighter size={14} aria-hidden />
              {t("pdf.highlights")} <span className="tabular-nums">{mine.length}</span>
            </>
          }
        >
          {(close) =>
            mine.length ? (
              <div className="max-h-80 w-80 overflow-y-auto">
                {mine.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      goTo(h.page);
                      close();
                    }}
                    className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-desk-deep focus-visible:bg-desk-deep"
                  >
                    <span className="line-clamp-2 text-[14px]">«{h.text}»</span>
                    <span className="text-[12px] text-graphite">{t("pdf.page", { page: h.page })}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="w-64 px-2 py-1.5 text-[13px] text-graphite">{t("pdf.noHighlights")}</p>
            )
          }
        </Menu>

        <AskPdf key={node.src} texts={texts} title={node.title} onGo={goTo} ollamaUrl={ollamaUrl} model={model} onSetupAi={onSetupAi} onAnswer={onAnswer} />

        <div className="flex items-center rounded-md bg-desk-deep p-0.5">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))} aria-label={t("pdf.zoomOut")} className="rounded p-1 hover:bg-paper">
            <Minus size={13} />
          </button>
          <span className="w-10 text-center text-[12px] tabular-nums">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(3, z + 0.15))} aria-label={t("pdf.zoomIn")} className="rounded p-1 hover:bg-paper">
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div ref={scroller} onMouseUp={onMouseUp} className="relative min-h-0 flex-1 overflow-auto px-6 py-6">
        {error && <p className="text-pencil-red">{t("pdf.error")}</p>}
        {!pdf && !error && (
          <p className="flex items-center gap-2 text-graphite">
            <LoaderCircle size={15} className="animate-spin" aria-hidden />
            {t("pdf.loading")}
          </p>
        )}
        {pdf &&
          sizes.map((s, i) => (
            <PdfPage
              key={i}
              pdf={pdf}
              number={i + 1}
              width={s.w * scale}
              height={s.h * scale}
              scale={scale}
              term={term}
              highlights={mine.filter((h) => h.page === i + 1)}
            />
          ))}
        {pending && (
          <button
            type="button"
            onMouseUp={(e) => e.stopPropagation()}
            onClick={() => {
              onHighlight({ page: pending.page, text: pending.text, rects: pending.rects });
              window.getSelection()?.removeAllRanges();
              setPending(null);
            }}
            style={{ top: pending.top, left: pending.left }}
            className="arrive absolute z-20 inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[13px] font-medium text-paper shadow-lg"
          >
            <Highlighter size={14} aria-hidden />
            {t("pdf.highlight")}
          </button>
        )}
      </div>
    </div>
  );
}

function PdfPage({
  pdf,
  number,
  width,
  height,
  scale,
  term,
  highlights,
}: {
  pdf: PDFDocumentProxy;
  number: number;
  width: number;
  height: number;
  scale: number;
  term: string;
  highlights: PdfHighlight[];
}) {
  const { t } = useTranslation();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textDiv = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(0);

  // Render the page only when it nears the viewport.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: ReturnType<PDFPageProxy["render"]> | null = null;
    (async () => {
      const page = await pdf.getPage(number);
      if (cancelled || !canvas.current || !textDiv.current) return;
      const viewport = page.getViewport({ scale });
      const dpr = window.devicePixelRatio || 1;
      const c = canvas.current;
      c.width = Math.floor(viewport.width * dpr);
      c.height = Math.floor(viewport.height * dpr);
      task = page.render({ canvas: c, viewport, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] });
      await task.promise.catch(() => undefined);
      if (cancelled) return;
      textDiv.current.replaceChildren();
      const layer = new TextLayer({ textContentSource: await page.getTextContent(), container: textDiv.current, viewport });
      await layer.render();
      if (!cancelled) setRendered((r) => r + 1);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, pdf, number, scale]);

  // Mark the words found by search.
  useEffect(() => {
    const f = term ? fold(term) : "";
    const spans = [...(textDiv.current?.querySelectorAll("span") ?? [])];
    const whole = spans.filter((s) => f && fold(s.textContent ?? "").includes(f));
    // A phrase can be split across lines: then we mark its words.
    const words = f.split(/\s+/).filter((w) => w.length > 3);
    const hits = whole.length || words.length < 2 ? whole : spans.filter((s) => words.some((w) => fold(s.textContent ?? "").includes(w)));
    spans.forEach((s) => s.classList.toggle("np-hit", hits.includes(s)));
  }, [term, rendered]);

  return (
    <div
      ref={wrap}
      data-page={number}
      aria-label={t("pdf.page", { page: number })}
      className="np-pdf-page sheet relative mx-auto mb-5 bg-white"
      style={{ width, height, ["--total-scale-factor" as string]: scale }}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[1]">
        {highlights.flatMap((h) =>
          h.rects.map((r, i) => (
            <span
              key={`${h.id}-${i}`}
              className="np-mark absolute"
              style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
            />
          )),
        )}
      </div>
      <div ref={textDiv} className="textLayer z-[2]" />
    </div>
  );
}

/** Ask a local model about excerpts selected from this PDF. */
function AskPdf({ texts, title, onGo, ollamaUrl, model, onSetupAi, onAnswer }: {
  texts: string[];
  title: string;
  onGo: (page: number) => void;
  ollamaUrl: string;
  model?: string;
  onSetupAi: () => void;
  onAnswer: (question: string, model: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [q, setQ] = useState("");
  const [state, setState] = useState<Awaited<ReturnType<typeof askPdf>> | "idle" | "busy" | "missing" | "error">("idle");
  const request = useRef<AbortController | null>(null);
  const hasText = useMemo(() => texts.some((page) => page.trim()), [texts]);
  useEffect(() => () => request.current?.abort(), []);

  const ask = async () => {
    const question = q.trim();
    if (!question || !hasText || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState("busy");
    const timeout = window.setTimeout(() => controller.abort(new DOMException("PDF question timed out", "TimeoutError")), 180_000);
    try {
      const answer = await askPdf(question, texts, { lang: i18n.language, ollamaUrl, model, signal: controller.signal });
      controller.signal.throwIfAborted();
      setState(answer);
      if (answer) onAnswer(question, answer.by);
    } catch (e) {
      if (controller.signal.aborted && controller.signal.reason?.name !== "TimeoutError") return;
      setState(e instanceof NoLocalModelError ? "missing" : "error");
    } finally {
      window.clearTimeout(timeout);
      request.current = null;
    }
  };

  return (
    <Menu
      label={t("pdf.ask")}
      triggerClassName="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-pencil-blue hover:bg-blue-wash aria-expanded:bg-blue-wash"
      trigger={
        <>
          <Sparkles size={14} aria-hidden />
          {t("pdf.ask")}
          <AiPlanBadge />
        </>
      }
    >
      {() => (
        <div className="max-h-[55vh] w-80 overflow-y-auto p-1.5">
          <p className="mb-2 text-[12.5px] text-graphite">{t("pdf.askIntro", { title })}</p>
          <textarea
            role="menuitem"
            value={q}
            maxLength={1000}
            disabled={state === "busy"}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask();
              }
            }}
            rows={2}
            placeholder={t("pdf.askPlaceholder")}
            className="w-full resize-none rounded-md border border-rule bg-transparent px-2.5 py-1.5 text-[13.5px] focus:border-pencil-blue focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void ask()}
            disabled={state === "busy" || !hasText || !q.trim()}
            className="mt-1.5 w-full rounded-md bg-pencil-blue px-3 py-1 text-[13px] font-medium text-paper disabled:opacity-40"
          >
            {state === "busy" ? t("research.asking") : t("pdf.askButton")}
          </button>
          {state === "busy" && (
            <button type="button" className="mt-1.5 w-full rounded-md px-3 py-1 text-[13px] hover:bg-desk-deep" onClick={() => {
              request.current?.abort();
              setState("idle");
            }}>
              {t("import.cancel")}
            </button>
          )}
          {texts.length > 0 && !hasText && <p className="mt-2 text-[13px] text-graphite">{t("pdf.askNoText")}</p>}
          {state === null && <p className="mt-2 text-[13px] text-graphite" role="status">{t("pdf.askNone")}</p>}
          {state === "missing" && <p className="mt-2 text-[13px] text-graphite" role="status">
            {t("research.noLocal")}{" "}<button type="button" onClick={onSetupAi} className="underline underline-offset-2">{t("research.setup")}</button>
          </p>}
          {state === "error" && <p className="mt-2 text-[13px] text-pencil-red" role="status">{t("pdf.askError")}</p>}
          {state && typeof state === "object" && (
            <div className="arrive mt-2.5 border-t border-rule pt-2" role="status">
              <p className="text-[14px] leading-snug">{state.text}</p>
              <ul className="mt-2 space-y-2">
                {state.sources.map((source) => (
                  <li key={source.id}>
                    <button type="button" onClick={() => onGo(source.page)} className="text-[12.5px] text-pencil-blue hover:underline">
                      {t("pdf.goToPage", { page: source.page })}
                    </button>
                    <p className="line-clamp-3 text-[12px] text-graphite">{source.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Menu>
  );
}
