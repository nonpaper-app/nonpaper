import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BinderNode } from "../data/sample";
import { MapView } from "./MapView";
import type { MapArea } from "../maps/area";
import { TravelBar } from "./TravelBar";

interface Props {
  place: BinderNode;
  places: BinderNode[];
  year?: number;
  onMove: (id: string, lat: number, lng: number) => void;
  onOpen: (id: string) => void;
  area?: { info: MapArea; tiles: Blob };
}

/** The map in a place's card: today (OpenStreetMap) or in the story's years (OpenHistoricalMap). */
export function PlaceMap({ place, places, year, onMove, onOpen, area }: Props) {
  const { t } = useTranslation();
  const [when, setWhen] = useState<"today" | "then">("today");
  const [copied, setCopied] = useState(false);
  const placed = place.lat != null && place.lng != null;

  return (
    <section className="mb-8">
      {placed && year && (
        <div role="radiogroup" aria-label={t("travel.history")} className="mb-2 flex w-fit rounded-lg bg-desk-deep p-0.5">
          {(["today", "then"] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={when === w}
              onClick={() => setWhen(w)}
              className={`rounded-md px-2.5 py-0.5 text-[13px] ${
                when === w ? "bg-paper font-medium shadow-[0_1px_2px_rgba(31,38,34,0.12)]" : "text-graphite hover:text-ink"
              }`}
            >
              {w === "today" ? t("travel.today") : t("travel.then", { year })}
            </button>
          ))}
        </div>
      )}

      {when === "today" || !placed ? (
        <MapView places={places} activeId={place.id} onMove={onMove} onOpen={onOpen} area={area} className="h-72" />
      ) : (
        <iframe
          title={t("travel.historyYear", { year })}
          src={`https://embed.openhistoricalmap.org/#map=16/${place.lat}/${place.lng}&date=${year}&layer=O`}
          className="h-72 w-full rounded-[3px] border-0 shadow-[0_0_0_1px_var(--color-rule)]"
          loading="lazy"
        />
      )}

      <p className="mt-1.5 font-ui text-[12px] text-graphite">
        {!placed
          ? t("atlas.place", { title: place.title })
          : when === "then"
            ? t("travel.thenNote")
            : `${t("atlas.move")} ${t("atlas.offline")}`}
      </p>

      {placed && (
        <p className="mt-1 flex items-center gap-2 font-ui text-[12px] text-graphite">
          {t("atlas.coords")}: <span className="tabular-nums text-ink">{place.lat!.toFixed(5)}, {place.lng!.toFixed(5)}</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(`${place.lat!.toFixed(6)}, ${place.lng!.toFixed(6)}`);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
            className="text-pencil-blue hover:underline"
          >
            {copied ? t("atlas.copied") : t("atlas.copy")}
          </button>
        </p>
      )}

      {placed && <TravelBar lat={place.lat!} lng={place.lng!} year={year} />}
    </section>
  );
}
