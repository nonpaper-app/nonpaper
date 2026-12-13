import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, Trash2 } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { isDesktop } from "../desktop/tauriFs";
import { downloadArea, placesBounds, type MapArea } from "../maps/area";
import { MapView } from "./MapView";

interface Props {
  places: BinderNode[];
  onOpen: (id: string) => void;
  area?: { info: MapArea; tiles: Blob };
  onArea: (area: { info: MapArea; tiles: Blob } | undefined) => void;
  onCreateAt: (name: string, lat: number, lng: number) => void;
}

/** The map of all the project's places, and the area kept in the project for offline use. */
export function Atlas({ places, onOpen, area, onArea, onCreateAt }: Props) {
  const { t, i18n } = useTranslation();
  const unplaced = places.filter((p) => p.lat == null || p.lng == null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const bounds = placesBounds(places);

  const take = async () => {
    if (!bounds) return;
    setError("");
    setProgress({ done: 0, total: 0 });
    abort.current = new AbortController();
    try {
      const { bytes, area: info } = await downloadArea(bounds, {
        signal: abort.current.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      onArea({ info, tiles: new Blob([bytes as BlobPart], { type: "application/vnd.pmtiles" }) });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(t("atlas.area.failed", { error: (e as Error).message }));
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  const mb = (n: number) => (n / 1e6).toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="flex h-full flex-col px-6 pt-5 pb-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-[24px] font-medium">{t("atlas.title")}</h1>
        <p className="text-[12.5px] text-graphite">{t("atlas.intro")}</p>
      </div>
      <MapView places={places} onOpen={onOpen} area={area} onCreateAt={onCreateAt} className="min-h-0 flex-1" />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-graphite">
        {progress ? (
          <>
            <span className="flex items-center gap-1.5">
              <Loader2 size={13} className="animate-spin" aria-hidden />
              {progress.total ? t("atlas.area.progress", { done: progress.done, total: progress.total }) : t("atlas.area.starting")}
            </span>
            <button type="button" onClick={() => abort.current?.abort()} className="text-pencil-blue hover:underline">
              {t("atlas.area.stop")}
            </button>
          </>
        ) : area ? (
          <>
            <span>{t("atlas.area.saved", { date: date(area.info.at), size: mb(area.info.bytes) })}</span>
            {isDesktop() && bounds && (
              <button type="button" onClick={take} className="flex items-center gap-1 text-pencil-blue hover:underline">
                <Download size={13} aria-hidden />
                {t("atlas.area.update")}
              </button>
            )}
            <button type="button" onClick={() => onArea(undefined)} className="flex items-center gap-1 text-pencil-blue hover:underline">
              <Trash2 size={13} aria-hidden />
              {t("atlas.area.remove")}
            </button>
          </>
        ) : !bounds ? (
          <span>{t("atlas.area.noPlaces")}</span>
        ) : isDesktop() ? (
          <button type="button" onClick={take} className="flex items-center gap-1 text-pencil-blue hover:underline">
            <Download size={13} aria-hidden />
            {t("atlas.area.take")}
          </button>
        ) : (
          <span>{t("atlas.area.desktopOnly")}</span>
        )}
        {error && <span className="text-pencil-red">{error}</span>}
      </div>
      {unplaced.length > 0 && (
        <p className="mt-2 text-[12.5px] text-graphite">
          {t("atlas.unplaced", { count: unplaced.length })}:{" "}
          {unplaced.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ", "}
              <button type="button" onClick={() => onOpen(p.id)} className="text-pencil-blue hover:underline">
                {p.title}
              </button>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
