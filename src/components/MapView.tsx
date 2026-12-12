import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { leafletLayer } from "protomaps-leaflet";
import { PMTiles } from "pmtiles";
import type { BinderNode } from "../data/sample";
import { AREA_MAX_ZOOM, BytesSource, type MapArea } from "../maps/area";

interface Props {
  places: BinderNode[];
  /** The open place: its marker is highlighted and a click on the map moves it. */
  activeId?: string;
  onMove?: (id: string, lat: number, lng: number) => void;
  onOpen?: (id: string) => void;
  className?: string;
  /** The area taken for offline use, and its tiles: drawn on this computer, with or without a connection. */
  area?: { info: MapArea; tiles: Blob };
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
export function MapView({ places, activeId, onMove, onOpen, className = "", area }: Props) {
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

  return (
    <div
      ref={el}
      role="region"
      aria-label={t("atlas.title")}
      className={`np-map overflow-hidden rounded-[3px] shadow-[0_0_0_1px_var(--color-rule)] ${className}`}
    />
  );
}
