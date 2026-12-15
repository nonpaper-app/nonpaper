import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";
import { isDesktop } from "../desktop/tauriFs";
import { fetchPage, pageUrl, type WebPage } from "../import/webPage";

/** Asks for the address of a web page to keep in Materials. `start`: an address dropped on the binder. */
export function WebPageDialog({ start, onAdd, onClose }: { start: string; onAdd: (page: WebPage) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const closed = useRef(false);
  const [address, setAddress] = useState(start);
  const [state, setState] = useState<"idle" | "bad" | "busy">("idle");
  useEffect(() => {
    closed.current = false;
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      closed.current = true;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="web-page-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl bg-paper p-5 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const url = pageUrl(address);
          if (!url) return setState("bad");
          setState("busy");
          const page = await fetchPage(url);
          if (!closed.current) onAdd(page);
        }}
      >
        <h2 id="web-page-title" className="text-[17px] font-medium">
          {t("webPage.title")}
        </h2>
        <p className="mt-1 text-[13px] text-graphite">{t(isDesktop() ? "webPage.hintDesktop" : "webPage.hintWeb")}</p>
        <input
          autoFocus
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setState("idle");
          }}
          placeholder="https://"
          aria-label={t("webPage.address")}
          aria-invalid={state === "bad"}
          inputMode="url"
          spellCheck={false}
          className="mt-3 w-full rounded-md border border-rule bg-transparent px-2.5 py-1.5 text-[14px] focus:border-ink focus:outline-none"
        />
        {state === "bad" && (
          <p role="alert" className="mt-1.5 text-[12.5px] text-pencil-red">
            {t("webPage.bad")}
          </p>
        )}
        <div className="mt-4 flex items-center justify-end gap-2 text-[13.5px]">
          {state === "busy" && (
            <span role="status" className="mr-auto flex items-center gap-1.5 text-graphite">
              <LoaderCircle size={14} className="animate-spin" aria-hidden />
              {t("webPage.busy")}
            </span>
          )}
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 hover:bg-desk-deep">
            {t("webPage.cancel")}
          </button>
          <button type="submit" disabled={state === "busy"} className="rounded-md bg-ink px-3.5 py-1.5 font-medium text-paper disabled:opacity-40">
            {t("webPage.add")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
