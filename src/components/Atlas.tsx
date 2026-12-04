import { useTranslation } from "react-i18next";
import type { BinderNode } from "../data/sample";
import { MapView } from "./MapView";

/** The map of all the project's places. */
export function Atlas({ places, onOpen }: { places: BinderNode[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const unplaced = places.filter((p) => p.lat == null || p.lng == null);
  return (
    <div className="flex h-full flex-col px-6 pt-5 pb-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-[24px] font-medium">{t("atlas.title")}</h1>
        <p className="text-[12.5px] text-graphite">{t("atlas.intro")}</p>
      </div>
      <MapView places={places} onOpen={onOpen} className="min-h-0 flex-1" />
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
