import { useTranslation } from "react-i18next";
import { Clock, Footprints } from "lucide-react";

interface Props {
  lat: number;
  lng: number;
  /** Year the story is set in, for the historical maps. */
  year?: number;
}

/**
 * Travel to the places: opens street-level view and historical maps
 * at the exact spot, with no API keys.
 */
export function TravelBar({ lat, lng, year }: Props) {
  const { t } = useTranslation();
  const z = 18;
  const trips = [
    {
      id: "panoramax",
      icon: Footprints,
      label: "Panoramax",
      hint: t("travel.panoramax"),
      url: `https://api.panoramax.xyz/?focus=pic&map=${z}/${lat}/${lng}`,
    },
    {
      id: "mapillary",
      icon: Footprints,
      label: "Mapillary",
      hint: t("travel.mapillary"),
      url: `https://www.mapillary.com/app/?lat=${lat}&lng=${lng}&z=${z}`,
    },
    {
      id: "streetview",
      icon: Footprints,
      label: "Street View",
      hint: t("travel.streetview"),
      url: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    },
    {
      id: "history",
      icon: Clock,
      label: year ? t("travel.historyYear", { year }) : t("travel.history"),
      hint: t("travel.historyHint"),
      url: `https://embed.openhistoricalmap.org/#map=${z - 1}/${lat}/${lng}${year ? `&date=${year}` : ""}`,
    },
  ];

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[12.5px] font-semibold text-graphite">{t("travel.title")}</p>
      <ul className="flex flex-wrap gap-1.5">
        {trips.map(({ id, icon: Icon, label, hint, url }) => (
          <li key={id}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              title={hint}
              className="inline-flex items-center gap-1.5 rounded-full border border-rule px-2.5 py-0.5 font-ui text-[13px] text-ink no-underline hover:border-pencil-blue hover:text-pencil-blue"
            >
              <Icon size={13} aria-hidden />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
