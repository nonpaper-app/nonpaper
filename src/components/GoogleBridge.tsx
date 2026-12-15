import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";
import { GoogleCancelled, pickDocument, signIn } from "../connectors/google";

/**
 * The web page the desktop app opens in the browser to reach Google Drive: Google signs in only on web
 * pages it knows. It asks for access (and lets the writer pick a document), then hands the result to the
 * app's one-time address on this computer, http://127.0.0.1:<port>. The token never leaves the computer.
 */
export function GoogleBridge({ params }: { params: URLSearchParams }) {
  const { t, i18n } = useTranslation();
  const [phase, setPhase] = useState<"ready" | "busy" | "done" | "error">("ready");
  const action = params.get("action") === "pick" ? "pick" : "token";
  const port = Number(params.get("port"));
  const state = params.get("state") ?? "";
  const valid = Number.isInteger(port) && port >= 1024 && port <= 65535 && /^[\w-]{16,64}$/.test(state);

  const back = (q: Record<string, string>) => {
    window.location.href = `http://127.0.0.1:${port}/done?${new URLSearchParams({ state, ...q })}`;
  };

  const go = async () => {
    setPhase("busy");
    try {
      const tok = await signIn();
      const expires = String(Math.max(60, Math.round((tok.expires - Date.now()) / 1000)));
      if (action === "token") {
        setPhase("done");
        return back({ token: tok.token, expires });
      }
      const picked = await pickDocument(tok.token, i18n.language);
      setPhase("done");
      if (!picked) return back({ cancel: "1" });
      back({ token: tok.token, expires, id: picked.id, name: picked.name, mime: picked.mimeType });
    } catch (e) {
      if (e instanceof GoogleCancelled) {
        setPhase("done");
        return back({ cancel: "1" });
      }
      console.error(e);
      setPhase("error");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-desk px-6 text-ink">
      <div className="w-full max-w-[30rem] rounded-xl bg-paper px-8 py-7 shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.4)]">
        <h1 className="text-[22px] font-medium">{t(`connect.google.title.${action}`)}</h1>
        {!valid ? (
          <p className="mt-3 text-[14.5px] text-pencil-red">{t("connect.google.invalid")}</p>
        ) : phase === "done" ? (
          <p className="mt-3 text-[14.5px]">{t("connect.google.done")}</p>
        ) : (
          <>
            <p className="mt-3 text-[14.5px] text-graphite">{t(`connect.google.intro.${action}`)}</p>
            <p className="mt-2 text-[13px] text-graphite">{t("connect.google.scope")}</p>
            {phase === "error" && <p className="mt-3 text-[14px] text-pencil-red">{t("connect.google.failed")}</p>}
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => void go()}
                disabled={phase === "busy"}
                className="flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-[14px] font-medium text-paper disabled:opacity-50"
              >
                {phase === "busy" && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
                {t("connect.google.continue")}
              </button>
              <button type="button" onClick={() => back({ cancel: "1" })} className="rounded-md px-3 py-2 text-[14px] hover:bg-desk-deep">
                {t("connect.google.cancel")}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
