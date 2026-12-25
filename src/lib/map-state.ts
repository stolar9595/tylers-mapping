import { imageryRoot } from "./field";
import { z } from "zod";
import { dataset } from "./dataset-file";
import { BASEMAPS, OSM_TILE_OVERLAYS } from "./map-layers";
import type { MapState } from "./map-sessions";

import { filterSchema, safeServiceUrl } from "./arcgis";
export { safeServiceUrl };

const lat = z.number().min(-90).max(90);
const lng = z.number().finite();
const zoom = z.number().min(0).max(30);
const id = z.string().min(1).max(256);
const overlay = z
  .object({
    id,
    name: z.string().max(512),
    group: z.string().max(60).optional(),
    weight: z.number().min(1).max(10).optional(),
    radius: z.number().min(2).max(20).optional(),
    fillOpacity: z.number().min(0).max(1).optional(),
    type: z.enum(["tile", "wms", "esri-feature", "esri-dynamic", "geojson"]),
    visible: z.boolean(),
    opacity: z.number().min(0).max(1),
    color: z.string().regex(/^#[a-f0-9]{3,8}$/i),
    builtin: z.boolean().optional(),
    maxZoom: zoom.optional(),
    url: z.string().refine(safeServiceUrl).optional(),
    arcFilter: filterSchema.optional(),
    wmsLayers: z.string().optional(),
    geojson: dataset.optional(),
  })
  .refine((o) => {
    if (o.arcFilter && !o.type.startsWith("esri-")) return false;
    if (o.type === "geojson" && o.geojson) return !o.url;
    if (!o.url || o.geojson) return false;
    if (o.type === "wms") return !!o.wmsLayers;
    if (o.type === "tile")
      return !o.url
        .match(/\{[^}]*\}/g)
        ?.some((part) => !["{x}", "{y}", "{z}", "{s}", "{r}", "{-y}"].includes(part));
    return true;
  });

const drawing = z
  .object({
    id,
    kind: z.enum(["line", "area", "note"]),
    points: z.array(z.tuple([lat, lng])),
    label: z.string().max(4096).optional(),
    note: z.string().max(4096).optional(),
    color: z.string().regex(/^#[a-f0-9]{6}$/i).optional(),
    showLabel: z.boolean().optional(),
  })
  .refine((d) => d.points.length >= { note: 1, line: 2, area: 3 }[d.kind]);

const stateSchema = z.object({
  basemapId: z.string().refine((value) => BASEMAPS.some((b) => b.id === value)),
  overlays: z
    .array(overlay)
    .refine((items) => new Set(items.map((o) => o.id)).size === items.length),
  drawings: z.array(drawing),
  bookmarks: z.array(z.object({ name: z.string().min(1).max(80), lat, lng, zoom })).optional(),
  view: z.object({ lat, lng, zoom }).nullable(),
});

export function parseMapState(value: unknown): MapState {
  const parsed = stateSchema.safeParse(value);
  if (!parsed.success)
    throw new Error(
      "Invalid map data. Check layers, coordinates and HTTPS URLs without credentials.",
    );
  const state = parsed.data as MapState;
  // Leaflet renders attribution as HTML. Only restore trusted application markup.
  for (const layer of state.overlays) {
    const tile = OSM_TILE_OVERLAYS.find((t) => t.url === layer.url);
    if (tile) layer.attribution = tile.attribution;
    if (layer.url?.startsWith(imageryRoot)) layer.attribution = "NASA EOSDIS GIBS · MODIS Terra";
  }
  return state;
}
