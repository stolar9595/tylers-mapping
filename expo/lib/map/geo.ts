/** Web Mercator maths and geodesic measurements shared by the map, its layers and the drawing tools. */
export type LatLng = [number, number]; // [lat, lng]

export const TILE = 256;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 19;
export const EARTH_RADIUS_M = 6371008.8;
const MERC = 20037508.342789244;
const rad = (d: number) => (d * Math.PI) / 180;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Longitude as a 0–1 fraction of the world's width. */
export function lngToX(lng: number): number {
  return (lng + 180) / 360;
}

/** Latitude as a 0–1 fraction of the world's height, north at 0. */
export function latToY(lat: number): number {
  const s = Math.sin(rad(clamp(lat, -85.0511, 85.0511)));
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

export function xToLng(x: number): number {
  return x * 360 - 180;
}

export function yToLat(y: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
}

/** Width of the whole world in points at a zoom level. */
export function worldSize(zoom: number): number {
  return TILE * Math.pow(2, zoom);
}

/** EPSG:3857 bounding box of a tile as [minX, minY, maxX, maxY]. */
export function tileBounds(x: number, y: number, z: number): [number, number, number, number] {
  const n = Math.pow(2, z);
  const span = (2 * MERC) / n;
  const minX = -MERC + x * span;
  const maxY = MERC - y * span;
  return [minX, maxY - span, minX + span, maxY];
}

/** Great-circle distance between two points, in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length of a line, in metres. */
export function pathLength(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversine(points[i - 1]!, points[i]!);
  return total;
}

/** Area of a polygon on the sphere, in square metres. */
export function polygonArea(points: LatLng[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i]!;
    const p2 = points[(i + 1) % points.length]!;
    const delta = (p2[1] - p1[1]) % 360;
    const shortest = delta > 180 ? delta - 360 : delta < -180 ? delta + 360 : delta;
    sum += rad(shortest) * (2 + Math.sin(rad(p1[0])) + Math.sin(rad(p2[0])));
  }
  return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 100000 ? 0 : 2)} km` : `${m.toFixed(0)} m`;
}

export function formatArea(m2: number): string {
  if (m2 >= 1e6) return `${(m2 / 1e6).toFixed(m2 >= 1e8 ? 0 : 2)} km²`;
  if (m2 >= 1e4) return `${(m2 / 1e4).toFixed(2)} ha`;
  return `${m2.toFixed(0)} m²`;
}

export interface Drawing {
  id: string;
  kind: "line" | "area" | "note";
  points: LatLng[];
  /** Title for lines and areas; the text of a pin. */
  label?: string;
  note?: string;
  color?: string;
  /** False hides the label on the map. */
  showLabel?: boolean;
}

export const DRAWING_COLOR = "#facc15";
export const DRAWING_COLORS = ["#facc15", "#f43f5e", "#f59e0b", "#22c55e", "#38bdf8", "#a78bfa"];

export function drawingSummary(d: Drawing): string {
  if (d.kind === "line") return formatDistance(pathLength(d.points));
  if (d.kind === "area") return formatArea(polygonArea(d.points));
  return d.label ?? "";
}

/** Map label: the title, then the measurement for lines and areas. */
export function drawingLabel(d: Drawing): string {
  if (d.kind === "note") return d.label ?? "";
  return d.label ? `${d.label} · ${drawingSummary(d)}` : drawingSummary(d);
}

export function formatCoords(lat: number, lng: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lng).toFixed(4)}° ${lng < 0 ? "W" : "E"}`;
}

/** The blue the phone's own maps use for "you are here"; the same over every basemap. */
export const LOCATION_COLOR = "#2563eb";
