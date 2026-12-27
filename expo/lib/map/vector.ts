import { latToY, lngToX, xToLng, yToLat } from "./geo";
import type { MapLayer } from "./sources";

export interface Geometry {
  type: string;
  coordinates?: unknown;
  geometries?: Geometry[];
}
export interface Feature {
  type: "Feature";
  geometry: Geometry | null;
  properties: Record<string, unknown> | null;
}

export interface MapView {
  lat: number;
  lng: number;
  zoom: number;
}

const geojsonCache = new Map<string, Promise<Feature[]>>();

function toFeatures(data: unknown): Feature[] {
  const d = data as { type?: string; features?: Feature[] };
  if (d?.type === "FeatureCollection" && Array.isArray(d.features)) return d.features;
  if (d?.type === "Feature") return [d as Feature];
  if (d?.type) return [{ type: "Feature", geometry: d as Geometry, properties: {} }];
  return [];
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

/** West, south, east, north of what a screen of this size shows, with a margin. */
export function viewBounds(view: MapView, width: number, height: number, pad = 0.25): [number, number, number, number] {
  const ws = 256 * Math.pow(2, view.zoom);
  const cx = lngToX(view.lng);
  const cy = latToY(view.lat);
  const hw = ((width / 2) * (1 + pad)) / ws;
  const hh = ((height / 2) * (1 + pad)) / ws;
  return [
    Math.max(-180, xToLng(cx - hw)),
    yToLat(Math.min(1, cy + hh)),
    Math.min(180, xToLng(cx + hw)),
    yToLat(Math.max(0, cy - hh)),
  ];
}

/** The address that asks an ArcGIS feature layer for the shapes inside a box. */
export function featureQueryUrl(url: string, bounds: [number, number, number, number], zoom: number): string {
  const tolerance = 360 / (256 * Math.pow(2, zoom));
  const params = [
    "where=1%3D1",
    "outFields=*",
    "f=geojson",
    "outSR=4326",
    "inSR=4326",
    "geometryType=esriGeometryEnvelope",
    "spatialRel=esriSpatialRelIntersects",
    `geometry=${bounds.map((n) => n.toFixed(5)).join("%2C")}`,
    `maxAllowableOffset=${tolerance.toFixed(6)}`,
    "resultRecordCount=800",
  ];
  return `${url.replace(/\/$/, "")}/query?${params.join("&")}`;
}

/** Loads the shapes of a layer the app draws itself. Whole files are fetched once; live services per view. */
export function loadFeatures(
  layer: MapLayer,
  view: MapView,
  width: number,
  height: number,
  signal?: AbortSignal,
): Promise<Feature[]> {
  if (layer.type === "geojson") {
    let cached = geojsonCache.get(layer.url);
    if (!cached) {
      cached = getJson(layer.url).then(toFeatures);
      cached.catch(() => geojsonCache.delete(layer.url));
      geojsonCache.set(layer.url, cached);
    }
    return cached;
  }
  return getJson(featureQueryUrl(layer.url, viewBounds(view, width, height), view.zoom), signal).then(toFeatures);
}

export interface Projected {
  /** Filled outlines as one SVG path. */
  areas: string;
  /** Lines as one SVG path. */
  lines: string;
  points: { x: number; y: number; feature: Feature }[];
}

type Ring = [number, number][];

/** Turns shapes into screen drawing instructions for a view; `ox`/`oy` shift everything, for a padded canvas. */
export function projectFeatures(
  features: Feature[],
  view: MapView,
  width: number,
  height: number,
  ox = 0,
  oy = 0,
  maxPoints = 500,
): Projected {
  const ws = 256 * Math.pow(2, view.zoom);
  const cx = lngToX(view.lng);
  const cy = latToY(view.lat);
  const px = (lng: number) => (lngToX(lng) - cx) * ws + width / 2 + ox;
  const py = (lat: number) => (latToY(lat) - cy) * ws + height / 2 + oy;
  const minX = -width;
  const maxX = width * 2 + ox * 2;
  const minY = -height;
  const maxY = height * 2 + oy * 2;
  const areas: string[] = [];
  const lines: string[] = [];
  const points: Projected["points"] = [];

  const ring = (coords: Ring, close: boolean, out: string[]) => {
    let d = "";
    let lastX = NaN;
    let lastY = NaN;
    let inside = false;
    let count = 0;
    for (const c of coords) {
      const x = px(c[0]);
      const y = py(c[1]);
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) inside = true;
      if (count > 0 && Math.abs(x - lastX) < 0.8 && Math.abs(y - lastY) < 0.8) continue;
      d += `${count === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      lastX = x;
      lastY = y;
      count++;
    }
    if (inside && count > 1) out.push(close ? `${d}Z` : d);
  };

  const visit = (g: Geometry | null, feature: Feature) => {
    if (!g) return;
    const c = g.coordinates;
    switch (g.type) {
      case "Point": {
        const [lng, lat] = c as [number, number];
        const x = px(lng);
        const y = py(lat);
        if (points.length < maxPoints && x >= ox - 20 && x <= width + ox + 20 && y >= oy - 20 && y <= height + oy + 20)
          points.push({ x, y, feature });
        break;
      }
      case "MultiPoint":
        for (const p of c as [number, number][]) visit({ type: "Point", coordinates: p }, feature);
        break;
      case "LineString":
        ring(c as Ring, false, lines);
        break;
      case "MultiLineString":
        for (const l of c as Ring[]) ring(l, false, lines);
        break;
      case "Polygon":
        for (const r of c as Ring[]) ring(r, true, areas);
        break;
      case "MultiPolygon":
        for (const poly of c as Ring[][]) for (const r of poly) ring(r, true, areas);
        break;
      case "GeometryCollection":
        for (const child of g.geometries ?? []) visit(child, feature);
        break;
    }
  };
  for (const f of features) visit(f.geometry, f);
  return { areas: areas.join(""), lines: lines.join(""), points };
}

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a[1] > lat !== b[1] > lat && lng < ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** True when a point falls inside a feature's outline (holes excluded). */
export function featureContains(feature: Feature, lng: number, lat: number): boolean {
  const g = feature.geometry;
  if (!g) return false;
  const polys: Ring[][] =
    g.type === "Polygon" ? [g.coordinates as Ring[]] : g.type === "MultiPolygon" ? (g.coordinates as Ring[][]) : [];
  return polys.some((rings) => rings.length > 0 && inRing(lng, lat, rings[0]!) && !rings.slice(1).some((h) => inRing(lng, lat, h)));
}

const TITLE_KEYS = ["name", "title", "place", "label", "city_name", "country", "state_name", "admin"];

/** A readable name for a shape, from the fields it carries. */
export function featureTitle(feature: Feature): string {
  const props = feature.properties ?? {};
  const keys = Object.keys(props);
  for (const want of TITLE_KEYS) {
    const key = keys.find((k) => k.toLowerCase() === want);
    const v = key ? props[key] : null;
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const first = keys.find((k) => typeof props[k] === "string" && (props[k] as string).trim().length > 1);
  return first ? String(props[first]) : "Feature";
}

/** Up to `limit` field and value pairs worth reading. */
export function featureFacts(feature: Feature, limit = 6): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(feature.properties ?? {})) {
    if (v == null || typeof v === "object" || /^(objectid|fid|shape_|globalid)/i.test(k)) continue;
    const text = String(v).trim();
    if (!text || text.length > 80 || /^https?:/i.test(text)) continue;
    out.push([k.replace(/_/g, " "), text]);
    if (out.length >= limit) break;
  }
  return out;
}
