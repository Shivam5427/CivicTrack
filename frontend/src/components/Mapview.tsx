import { useEffect, useRef } from "react";
import L from "leaflet";
import { CITY_CENTER } from "@/lib/format";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  color: string;
  kind: "project" | "complaint";
  pulse?: boolean;
  popupHtml: string;
  onClick?: () => void;
}

const GLYPH = {
  project:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M2 20h20M5 20V10l7-5 7 5v10"/></svg>',
  complaint:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M12 8v5M12 17h.01"/></svg>',
};

function pinIcon(m: MapMarker) {
  const size = m.kind === "project" ? 28 : 24;
  return L.divIcon({
    className: "",
    html: `<span class="ct-pin ${m.pulse ? "ct-pin-pulse" : ""}" data-testid="map-marker-${m.kind}" style="width:${size}px;height:${size}px;background:${m.color};${m.kind === "complaint" ? "border-radius:9999px 9999px 9999px 2px;transform:rotate(-45deg)" : ""}"><span style="${m.kind === "complaint" ? "transform:rotate(45deg);display:grid" : "display:grid"}">${GLYPH[m.kind]}</span></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, m.kind === "complaint" ? size : size / 2],
    popupAnchor: [0, -size / 2],
  });
}

/**
 * Leaflet + OpenStreetMap map. Imperative Leaflet under a React-owned div; markers are
 * re-synced whenever the `markers` array changes. `onPick` turns on click-to-place.
 */
export default function MapView({
  markers,
  height = 420,
  center = CITY_CENTER,
  zoom = 13,
  onPick,
  picked,
  fitToMarkers = false,
  flyTo,
  testId = "infrastructure-map",
}: {
  markers: MapMarker[];
  height?: number | string;
  center?: [number, number];
  zoom?: number;
  onPick?: (lat: number, lng: number) => void;
  picked?: [number, number] | null;
  fitToMarkers?: boolean;
  flyTo?: [number, number] | null;
  testId?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pickLayer = useRef<L.Marker | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: true }).setView(center, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => pickRef.current?.(e.latlng.lat, e.latlng.lng));
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const lg = layer.current;
    const m = map.current;
    if (!lg || !m) return;
    lg.clearLayers();
    markers.forEach((mk) => {
      const marker = L.marker([mk.lat, mk.lng], { icon: pinIcon(mk), riseOnHover: true }).bindPopup(mk.popupHtml, { maxWidth: 280 });
      if (mk.onClick) marker.on("click", mk.onClick);
      marker.addTo(lg);
    });
    if (fitToMarkers && markers.length > 1) {
      m.fitBounds(L.latLngBounds(markers.map((x) => [x.lat, x.lng] as [number, number])), { padding: [36, 36], maxZoom: 15 });
    }
  }, [markers, fitToMarkers]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (pickLayer.current) {
      pickLayer.current.remove();
      pickLayer.current = null;
    }
    if (picked) {
      pickLayer.current = L.marker(picked, {
        icon: pinIcon({ id: "pick", lat: picked[0], lng: picked[1], color: "#0284C7", kind: "complaint", popupHtml: "" }),
      }).addTo(m);
    }
  }, [picked]);

  useEffect(() => {
    if (flyTo && map.current) map.current.flyTo(flyTo, 16, { duration: 0.8 });
  }, [flyTo]);

  return (
    <div
      ref={el}
      data-testid={testId}
      role="application"
      aria-label="Interactive infrastructure map"
      className="relative z-0 w-full overflow-hidden rounded-xl border border-slate-200 shadow-sm"
      style={{ height }}
    />
  );
}

/** Escape user text before it goes into Leaflet popup HTML. */
export function esc(s: string | null | undefined): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
