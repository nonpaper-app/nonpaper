import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, CloudSun, LoaderCircle, MapPin, Moon, Sunrise } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { moonPhase, sunTimes } from "../sky/astro";
import { WEATHER_FROM_YEAR, compass, weatherKind, weatherOn, type DayWeather } from "../sky/weather";
import { ageOn } from "../ai/continuity";
import { Menu } from "./Menu";

interface Props {
  scene: BinderNode;
  places: BinderNode[];
  characters: BinderNode[];
  /** The scene's text, to see which characters it mentions. */
  text: string;
  onPatch: (id: string, patch: Partial<BinderNode>) => void;
}

/**
 * The scene's world at a glance, under its title: where, the sky that day (moon, sunrise, sunset),
 * the weather if the archive has it, and how old the characters in it are.
 */
export function SceneStrip({ scene, places, characters, text, onPatch }: Props) {
  const { t, i18n } = useTranslation();
  const place = places.find((p) => p.id === scene.placeId);
  const when = scene.when;
  const day = when?.slice(0, 10);
  // Noon of that day: the moon's phase and the day's sunrise do not depend on the exact hour.
  const date = day ? new Date(`${day}T12:00:00Z`) : null;
  const moon = date ? moonPhase(date) : null;
  const sun = date && place?.lat !== undefined && place.lng !== undefined ? sunTimes(date, place.lat, place.lng) : null;
  const year = day ? Number(day.slice(0, 4)) : 0;
  const [weather, setWeather] = useState<{ state: "idle" | "loading" | "none" | "error" } | { state: "ok"; w: DayWeather }>({ state: "idle" });
  useEffect(() => setWeather({ state: "idle" }), [day, place?.id]);

  // Local time at the place, from its longitude: good enough for sunrise in a novel, and works for 1923 too.
  const clock = (d: Date | null | undefined) => {
    if (!d || place?.lng === undefined) return "–";
    const local = new Date(d.getTime() + Math.round(place.lng / 15) * 3600_000);
    return `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  };

  const mentioned = characters.filter((c) => {
    const first = c.title.split(/\s+/)[0];
    return first && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "u").test(text);
  });
  const ages = when
    ? mentioned.flatMap((c) => {
        const a = c.born ? ageOn(c.born, when) : null;
        return a ? [{ name: c.title.split(/\s+/)[0], age: a[0] === a[1] ? String(a[0]) : `${a[0]}–${a[1]}` }] : [];
      })
    : [];

  const fetchWeather = async () => {
    if (!day || place?.lat === undefined || place.lng === undefined) return;
    setWeather({ state: "loading" });
    try {
      const w = await weatherOn(day, place.lat, place.lng);
      setWeather(w ? { state: "ok", w } : { state: "none" });
    } catch {
      setWeather({ state: "error" });
    }
  };

  const nf = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 });

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-graphite">
      <Menu
        label={t("strip.place")}
        align="left"
        triggerClassName="inline-flex items-center gap-1 rounded px-1 -mx-1 hover:bg-desk-deep hover:text-ink"
        trigger={
          <>
            <MapPin size={13} aria-hidden />
            {place?.title ?? t("strip.noPlace")}
            <ChevronDown size={11} aria-hidden />
          </>
        }
      >
        {(close) => (
          <>
            {[{ id: undefined as string | undefined, title: t("strip.noPlace") }, ...places].map((p) => (
              <button
                key={p.id ?? "none"}
                type="button"
                role="menuitemradio"
                aria-checked={scene.placeId === p.id}
                onClick={() => {
                  onPatch(scene.id, { placeId: p.id });
                  close();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13.5px] hover:bg-desk-deep focus-visible:bg-desk-deep"
              >
                <Check size={13} className={scene.placeId === p.id ? "" : "invisible"} aria-hidden />
                {p.title}
              </button>
            ))}
          </>
        )}
      </Menu>

      {moon && (
        <span className="inline-flex items-center gap-1" title={t("strip.moonHint")}>
          <Moon size={13} aria-hidden />
          {t(`strip.moon.${moon.name}`)} ({nf.format(moon.illumination * 100)}%)
        </span>
      )}
      {sun && (
        <span className="inline-flex items-center gap-1" title={t("strip.sunHint")}>
          <Sunrise size={13} aria-hidden />
          {t("strip.sun", { rise: clock(sun.sunrise), set: clock(sun.sunset) })}
        </span>
      )}
      {day && place?.lat !== undefined && (
        <span className="inline-flex items-center gap-1">
          <CloudSun size={13} aria-hidden />
          {year < WEATHER_FROM_YEAR ? (
            <span title={t("strip.weatherTooOld", { year: WEATHER_FROM_YEAR })}>{t("strip.weatherNone")}</span>
          ) : weather.state === "idle" ? (
            <button type="button" onClick={() => void fetchWeather()} className="underline decoration-rule underline-offset-2 hover:text-ink">
              {t("strip.weatherAsk")}
            </button>
          ) : weather.state === "loading" ? (
            <LoaderCircle size={12} className="animate-spin" aria-label={t("strip.weatherLoading")} />
          ) : weather.state === "ok" ? (
            <span title={t("strip.weatherSource")}>
              {t(`strip.weather.${weatherKind(weather.w.code)}`)}, {nf.format(weather.w.tMin)}–{nf.format(weather.w.tMax)} °C
              {weather.w.rain >= 1 && `, ${nf.format(weather.w.rain)} mm`}
              {`, ${t("strip.wind", { speed: nf.format(weather.w.windMax), from: compass(weather.w.windDir) })}`}
            </span>
          ) : (
            <span>{t(weather.state === "none" ? "strip.weatherNone" : "strip.weatherError")}</span>
          )}
        </span>
      )}
      {ages.length > 0 && (
        <span title={t("strip.agesHint")}>{ages.map((a) => t("strip.age", a)).join(", ")}</span>
      )}
    </div>
  );
}

/** For a character sheet: the date of birth, from which every scene shows their age. */
export function BornField({ node, onPatch }: { node: BinderNode; onPatch: (id: string, patch: Partial<BinderNode>) => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(node.born ?? "");
  useEffect(() => setValue(node.born ?? ""), [node.id, node.born]);
  const valid = value === "" || /^\d{4}(-\d{2}-\d{2})?$/.test(value);
  return (
    <label className="mt-3 flex items-center gap-2 text-[12.5px] text-graphite">
      {t("strip.born")}
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => valid && onPatch(node.id, { born: value || undefined })}
        placeholder={t("strip.bornPlaceholder")}
        aria-invalid={!valid}
        className={`w-28 rounded border bg-transparent px-1.5 py-0.5 tabular-nums focus:outline-none ${valid ? "border-rule focus:border-pencil-blue" : "border-pencil-red"}`}
      />
    </label>
  );
}
