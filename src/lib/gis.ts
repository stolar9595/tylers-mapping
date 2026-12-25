import type { Feature, FeatureCollection, GeoJSON, Geometry, Position } from "geojson";
import type { OverlayLayer } from "./map-layers";
import { drawingLabel, pathLength, type Drawing } from "./measure";

export type View = { lat: number; lng: number; zoom: number };
export type Bookmark = View & { name: string };
export type Bounds = [[number, number], [number, number]];

export function reorder(layers: OverlayLayer[], id: string, direction: 1 | -1) {
  const from = layers.findIndex((layer) => layer.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= layers.length) return layers;
  const next = [...layers];
  next.splice(from, 1);
  next.splice(to, 0, layers[from]!);
  return next;
}

export function features(data: GeoJSON): Feature[] {
  if (data.type === "FeatureCollection") return data.features;
  return [data.type === "Feature" ? data : { type: "Feature", geometry: data, properties: {} }];
}

export function boundsOf(rows: Feature[]): Bounds | null {
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  function visit(coords: Position | Position[] | Position[][] | Position[][][]) {
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const [x, y] = coords as [number, number];
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) > 90) return;
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    } else for (const child of coords) if (Array.isArray(child)) visit(child);
  }
  function geometry(g: Geometry | null) {
    if (g?.type === "GeometryCollection") g.geometries.forEach(geometry);
    else if (g) visit(g.coordinates);
  }
  rows.forEach((row) => geometry(row.geometry));
  return west === Infinity
    ? null
    : [
        [south, west],
        [north, east],
      ];
}

export function perimeter(points: Drawing["points"]) {
  return points.length ? pathLength([...points, points[0]!]) : 0;
}

export function drawingData(drawings: Drawing[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: drawings.map((d) => {
      const coords = d.points.map(([lat, lng]) => [lng, lat]);
      const geometry: Geometry =
        d.kind === "note"
          ? { type: "Point", coordinates: coords[0]! }
          : d.kind === "area"
            ? { type: "Polygon", coordinates: [[...coords, coords[0]!]] }
            : { type: "LineString", coordinates: coords };
      return { type: "Feature", geometry, properties: {
          name: drawingLabel(d),
          kind: d.kind,
          ...(d.note ? { description: d.note } : {}),
        },
      };
    }),
  };
}

export function dms(decimal: number, latitude: boolean) {
  const total = Math.round(Math.abs(decimal) * 360000) / 100;
  const degrees = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = (total % 60).toFixed(2);
  const direction = latitude ? (decimal < 0 ? "S" : "N") : decimal < 0 ? "W" : "E";
  return degrees + "° " + minutes + "′ " + seconds + "″ " + direction;
}

export function utmZone(lat: number, lng: number) {
  if (lat < -80 || lat > 84) return null;
  if (lat >= 56 && lat < 64 && lng >= 3 && lng < 12) return 32;
  if (lat >= 72 && lng >= 0 && lng < 42) return lng < 9 ? 31 : lng < 21 ? 33 : lng < 33 ? 35 : 37;
  return Math.min(60, Math.floor((lng + 180) / 6) + 1);
}

export async function project(
  pair: [number, number],
  zone: number,
  south: boolean,
  inverse = false,
) {
  const { default: proj4 } = await import("proj4");
  const utm =
    "+proj=utm +zone=" + zone + (south ? " +south" : "") + " +datum=WGS84 +units=m +no_defs";
  const result = inverse ? proj4(utm, "EPSG:4326", pair) : proj4("EPSG:4326", utm, pair);
  if (!result.every(Number.isFinite)) throw new Error("Check the coordinate values.");
  return result;
}
