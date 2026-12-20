/** Geodesic measurement helpers (spherical Earth, WGS84 mean radius). */
export type LatLng = [number, number]; // [lat, lng]

export const EARTH_RADIUS_M = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance between two points, in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length of a polyline, in metres. */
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
  label?: string;
}

export function drawingSummary(d: Drawing): string {
  if (d.kind === "line") return formatDistance(pathLength(d.points));
  if (d.kind === "area") return formatArea(polygonArea(d.points));
  return d.label ?? "";
}
