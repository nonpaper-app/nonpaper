import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { leafletLayer } from "protomaps-leaflet";
import { PMTiles } from "pmtiles";
import type { BinderNode } from "../data/sample";
import { AREA_MAX_ZOOM, BytesSource, type MapArea } from "../maps/area";
import type { Found } from "../maps/geocode";
import { MapSearch } from "./MapSearch";

interface Props {
  places: BinderNode[];
  /** The open place: its marker is highlighted and a click on the map moves it. */
  activeId?: string;
  onMove?: (id: string, lat: number, lng: number) => void;
  onOpen?: (id: string) => void;
  className?: string;
  /** The area taken for offline use, and its tiles: drawn on this computer, with or without a connection. */
  area?: { info: MapArea; tiles: Blob };
  /** In the atlas: make a new place where a search landed. */
  onCreateAt?: (name: string, lat: number, lng: number) => void;
}

const FALLBACK: L.LatLngTuple = [45.6495, 13.7768]; // Trieste, where the sample project is set

function pin(active: boolean, label: string) {
  return L.divIcon({
    className: "",
    html: `<span class="np-pin ${active ? "is-active" : ""}" aria-label="${label.replace(/"/g, "&quot;")}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 18],
  });
}

/** OpenStreetMap map with the project's places, rendered like a printed map. */
export function MapView({ places, activeId, onMove, onOpen, className = "", area, onCreateAt }: Props) {
  const { t } = useTranslation();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const offline = useRef<L.LayerGroup | null>(null);
  const handlers = useRef({ onMove, onOpen, activeId });
  handlers.current = { onMove, onOpen, activeId };

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      className: "np-tiles",
    }).addTo(m);
    m.attributionControl.setPrefix(false);
    m.on("click", (e) => {
      const { onMove, activeId } = handlers.current;
      if (onMove && activeId) onMove(activeId, e.latlng.lat, e.latlng.lng);
    });
    offline.current = L.layerGroup().addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // The offline area, over the online map: inside it the map needs no connection.
  const areaKey = area?.info.at;
  useEffect(() => {
    const group = offline.current;
    if (!group) return;
    group.clearLayers();
    if (!area) return;
    let gone = false;
    void area.tiles.arrayBuffer().then((buf) => {
      if (gone) return;
      const b = area.info.bounds;
      const lang = document.documentElement.lang?.slice(0, 2) || "en";
      // protomaps-leaflet's layer is a Leaflet GridLayer; its typings return a plain object.
      const tiles = leafletLayer({
        url: new PMTiles(new BytesSource(new Uint8Array(buf), `area:${area.info.at}`)),
        flavor: "light",
        lang,
        maxDataZoom: AREA_MAX_ZOOM,
        bounds: [
          [b.south, b.west],
          [b.north, b.east],
        ],
        attribution: '<a href="https://protomaps.com">Protomaps</a>',
        className: "np-tiles",
      }) as unknown as L.Layer;
      group.addLayer(tiles);
    });
    return () => {
      gone = true;
      group.clearLayers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaKey]);

  // Markers: redrawn when the places change.
  useEffect(() => {
    const m = map.current;
    const group = layer.current;
    if (!m || !group) return;
    group.clearLayers();
    const placed = places.filter((p) => p.lat != null && p.lng != null);
    for (const p of placed) {
      const active = p.id === activeId;
      L.marker([p.lat!, p.lng!], { icon: pin(active, p.title), keyboard: true, title: p.title })
        .bindTooltip(p.title, { direction: "top", offset: [0, -16], className: "np-tooltip" })
        .on("click", () => handlers.current.onOpen?.(p.id))
        .addTo(group);
    }
  }, [places, activeId]);

  // Framing: on the active place, otherwise on all places.
  const active = places.find((p) => p.id === activeId);
  const activeKey = active ? `${active.id}:${active.lat != null}` : "all";
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const placed = places.filter((p) => p.lat != null && p.lng != null);
    if (active?.lat != null) {
      m.setView([active.lat, active.lng!], 17);
    } else if (placed.length) {
      m.fitBounds(L.latLngBounds(placed.map((p) => [p.lat!, p.lng!] as L.LatLngTuple)), {
        padding: [40, 40],
        maxZoom: 16,
      });
    } else {
      m.setView(FALLBACK, 14);
    }
    // Framing changes only when the open place changes, not on every pin move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  // A search result: the map goes there; on a place's card its pin moves, in the atlas a new place can start there.
  const [found, setFound] = useState<Found | null>(null);
  const foundLayer = useRef<L.Marker | null>(null);
  const pick = (f: Found) => {
    const m = map.current;
    if (!m) return;
    m.setView([f.lat, f.lng], Math.max(m.getZoom(), 16));
    const { onMove, activeId } = handlers.current;
    foundLayer.current?.remove();
    foundLayer.current = null;
    if (onMove && activeId) {
      onMove(activeId, f.lat, f.lng);
      setFound(null);
    } else {
      foundLayer.current = L.marker([f.lat, f.lng], { icon: L.divIcon({ className: "", html: '<span class="np-pin is-found"></span>', iconSize: [18, 18], iconAnchor: [9, 18] }) }).addTo(m);
      setFound(f);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={el}
        role="region"
        aria-label={t("atlas.title")}
        className="np-map h-full w-full overflow-hidden rounded-[3px] shadow-[0_0_0_1px_var(--color-rule)]"
      />
      <MapSearch onPick={pick} placeholder={t(activeId && onMove ? "atlas.search.placeholderPlace" : "atlas.search.placeholder")} />
      {found && onCreateAt && (
        <div className="absolute bottom-3 left-1/2 z-[500] flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-md bg-paper px-3 py-2 font-ui text-[13px] shadow-[0_0_0_1px_var(--color-rule),0_10px_24px_-12px_rgb(0_0_0/0.45)]">
          <span className="truncate">{found.name.split(",")[0]}</span>
          <button
            type="button"
            onClick={() => {
              onCreateAt(found.name.split(",")[0], found.lat, found.lng);
              foundLayer.current?.remove();
              foundLayer.current = null;
              setFound(null);
            }}
            className="shrink-0 font-medium text-pencil-blue hover:underline"
          >
            {t("atlas.search.create")}
          </button>
        </div>
      )}
    </div>
  );
}
