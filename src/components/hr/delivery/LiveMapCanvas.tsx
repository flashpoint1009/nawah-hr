import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapCourier = { id: string; name: string; lat: number; lng: number; online: boolean; selected: boolean };
export type MapStop = { id: string; label: string; lat: number; lng: number; status: string };

type Props = {
  couriers: MapCourier[];
  stops: MapStop[];
  trail: [number, number][];
  onSelectCourier: (id: string) => void;
};

const CAIRO: [number, number] = [30.0444, 31.2357];

function courierIcon(c: MapCourier) {
  const tone = c.online ? "bg-primary" : "bg-muted-foreground";
  const ring = c.selected ? "ring-4 ring-gold/60" : "ring-2 ring-card";
  return L.divIcon({
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div class="grid h-9 w-9 place-items-center rounded-full ${tone} ${ring} text-xs font-bold text-primary-foreground shadow-lg">${c.name.trim().charAt(0)}</div>`,
  });
}
function stopIcon(s: MapStop) {
  const tone = s.status === "out_for_delivery" ? "bg-gold" : s.status === "failed" ? "bg-destructive" : "bg-foreground";
  return L.divIcon({
    className: "",
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<div class="h-3.5 w-3.5 rounded-full border-2 border-card ${tone} shadow"></div>`,
  });
}

/** Browser-only Leaflet canvas (loaded lazily so the server never imports Leaflet). */
export default function LiveMapCanvas({ couriers, stops, trail, onSelectCourier }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!box.current || map.current) return;
    map.current = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(CAIRO, 11);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const bounds: L.LatLngExpression[] = [];
    for (const s of stops) {
      L.marker([s.lat, s.lng], { icon: stopIcon(s) }).bindTooltip(s.label, { direction: "top" }).addTo(g);
      bounds.push([s.lat, s.lng]);
    }
    if (trail.length > 1) L.polyline(trail, { weight: 4, opacity: 0.7, className: "stroke-primary" }).addTo(g);
    for (const c of couriers) {
      L.marker([c.lat, c.lng], { icon: courierIcon(c), zIndexOffset: 1000 })
        .bindTooltip(`${c.name}${c.online ? "" : " (غير متصل)"}`, { direction: "top" })
        .on("click", () => onSelectCourier(c.id))
        .addTo(g);
      bounds.push([c.lat, c.lng]);
    }
    const selected = couriers.find((c) => c.selected);
    if (selected) m.setView([selected.lat, selected.lng], Math.max(m.getZoom(), 14));
    else if (!fitted.current && bounds.length) { m.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 14 }); fitted.current = true; }
  }, [couriers, stops, trail, onSelectCourier]);

  return <div ref={box} className="h-full w-full" aria-label="الخريطة الحية للمناديب" />;
}
