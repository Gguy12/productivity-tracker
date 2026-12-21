import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Coordinates } from "../../core/places";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const WORLD: L.LatLngTuple = [20, 0];
const WORLD_ZOOM = 2;
const PLACE_ZOOM = 15;
// Leaflet sets SVG colour attributes, which can't hold var(), so the theme token is read at draw time.
const pinColor = () => getComputedStyle(document.documentElement).getPropertyValue("--color-protocol").trim() || "currentColor";

/** A tappable map: shows the picked point with its reminder radius, and reports where it was tapped. */
export default function LeafletMap({ center, picked, radiusKm, onPick }: { center: Coordinates | null; picked: Coordinates | null; radiusKm: number; onPick: (at: Coordinates) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  // The map's click handler is set once, so it reads the latest onPick through a ref.
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (box.current === null) return;
    const created = L.map(box.current, { attributionControl: true }).setView(WORLD, WORLD_ZOOM);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(created);
    created.on("click", (event: L.LeafletMouseEvent) => {
      pick.current({ lat: event.latlng.lat, lng: event.latlng.lng });
    });
    layer.current = L.layerGroup().addTo(created);
    map.current = created;
    return () => {
      created.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (center !== null) map.current?.setView([center.lat, center.lng], PLACE_ZOOM);
  }, [center]);

  useEffect(() => {
    const group = layer.current;
    if (group === null) return;
    group.clearLayers();
    if (picked === null) return;
    const color = pinColor();
    L.circle([picked.lat, picked.lng], { radius: radiusKm * 1000, color, weight: 2, fillOpacity: 0.1 }).addTo(group);
    L.circleMarker([picked.lat, picked.lng], { radius: 8, color, weight: 2, fillOpacity: 1 }).addTo(group);
  }, [picked, radiusKm]);

  return <div ref={box} role="application" aria-label="Map. Tap to pick the place." className="h-72 w-full rounded-md border border-line" />;
}
