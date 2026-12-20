import { haversine, type LatLng } from "./measure";
import type { OverlayLayer } from "./map-layers";

export function sampleLine(points: LatLng[], count = 32): LatLng[] {
  if (points.length < 2 || count < 2) throw new Error("Draw a longer line.");
  const distances = [0];
  for (let i = 1; i < points.length; i++)
    distances.push(distances[i - 1]! + haversine(points[i - 1]!, points[i]!));
  const total = distances.at(-1)!;
  if (total < 1 || total > 49000)
    throw new Error("Use a line between 1 m and 49 km for one elevation request.");
  let i = 1;
  return Array.from({ length: count }, (_, step) => {
    const target = (total * step) / (count - 1);
    while (i < points.length - 1 && distances[i]! <= target) i++;
    const [a, b] = [points[i - 1]!, points[i]!];
    if (Math.abs(a[1] - b[1]) > 180) throw new Error("Split this line at the date line.");
    const ratio = (target - distances[i - 1]!) / (distances[i]! - distances[i - 1]! || 1);
    const lat = a[0] + (b[0] - a[0]) * ratio;
    const lng = a[1] + (b[1] - a[1]) * ratio;
    if (Math.abs(lat) > 85.05 || Math.abs(lng) > 179.99)
      throw new Error("Outside ArcGIS elevation coverage.");
    return [lat, lng];
  });
}

// Test a point against a drawn ring, counting points on the boundary.
export function inside([lat, lng]: LatLng, ring: LatLng[]) {
  let included = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [y, x] = ring[i]!,
      [v, u] = ring[j]!;
    const cross = (lat - y) * (u - x) - (lng - x) * (v - y);
    if (
      Math.abs(cross) < 1e-12 &&
      lng >= Math.min(x, u) &&
      lng <= Math.max(x, u) &&
      lat >= Math.min(y, v) &&
      lat <= Math.max(y, v)
    )
      return true;
    if (y > lat !== v > lat && lng < ((u - x) * (lat - y)) / (v - y) + x) included = !included;
  }
  return included;
}

export const imageryRoot =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/";
export function imagery(date: string): OverlayLayer {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date < "2000-02-24" ||
    date > new Date().toISOString().slice(0, 10) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw new Error("Choose a valid observation date.");
  return {
    id: "terra-" + date,
    name: "Terra · " + date,
    type: "tile",
    visible: true,
    opacity: 1,
    color: "#0ea5e9",
    maxZoom: 9,
    attribution: "NASA EOSDIS GIBS · MODIS Terra",
    url: imageryRoot + date + "/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg",
  };
}
