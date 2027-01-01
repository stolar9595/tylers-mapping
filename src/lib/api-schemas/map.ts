import { z } from "zod/v4";

// The phone app's view of a saved map. The website stores a richer "state"
// (see src/lib/map-state.ts); these helpers translate between the two without
// dropping what the phone cannot show.

export const LAYER_TYPES = ["tile", "wms", "esri-feature", "esri-dynamic", "geojson"] as const;

export const ApiMapLayer = z.object({
  id: z.string().min(1).max(256),
  name: z.string().max(512),
  type: z.enum(LAYER_TYPES),
  url: z.string().min(1).max(2048),
  wmsLayers: z.string().max(1024).optional(),
  category: z.string().max(60).optional(),
  maxZoom: z.number().min(0).max(30).optional(),
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
  color: z.string().max(9),
});

export const ApiDrawing = z.object({
  id: z.string().min(1).max(256),
  kind: z.enum(["line", "area", "note"]),
  /** [lat, lng] pairs. */
  points: z.array(z.array(z.number()).length(2)).max(20000),
  label: z.string().max(4096).optional(),
  note: z.string().max(4096).optional(),
  color: z.string().max(7).optional(),
  showLabel: z.boolean().optional(),
});

export const ApiView = z.object({ lat: z.number(), lng: z.number(), zoom: z.number() });
export const ApiBookmark = ApiView.extend({ name: z.string().min(1).max(80) });

export const ApiMapState = z.object({
  basemapId: z.string().min(1).max(64),
  layers: z.array(ApiMapLayer).max(300),
  drawings: z.array(ApiDrawing).max(2000),
  bookmarks: z.array(ApiBookmark).max(200),
  view: ApiView.nullable(),
});

export const ApiCollection = z.string().trim().min(1).max(60).nullable();
export const ApiMapName = z.string().trim().min(1).max(120);

export const ApiMapSummary = z.object({
  id: z.uuid(),
  name: z.string(),
  collection: z.string().nullable(),
  updatedAt: z.iso.datetime({ offset: true }),
  basemapId: z.string(),
  drawingCount: z.number(),
});

export const ApiMap = ApiMapSummary.extend({ state: ApiMapState });

export type ApiMapStateValue = z.infer<typeof ApiMapState>;
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const isLayerType = (v: unknown): v is (typeof LAYER_TYPES)[number] =>
  LAYER_TYPES.includes(v as (typeof LAYER_TYPES)[number]);

/** A layer the phone can draw: it must load from a link, not from data kept inside the map. */
function phoneCanShow(overlay: Obj): boolean {
  return typeof overlay["url"] === "string" && !!overlay["url"] && isLayerType(overlay["type"]);
}

/** Read a stored website map state leniently and describe it for the phone. */
export function toPhoneState(stored: unknown): ApiMapStateValue {
  const s = isObj(stored) ? stored : {};
  const view = isObj(s["view"]) ? ApiView.safeParse(s["view"]) : null;
  return {
    basemapId: typeof s["basemapId"] === "string" ? s["basemapId"] : "osm",
    layers: list(s["overlays"])
      .filter(phoneCanShow)
      .flatMap((o) => {
        const parsed = ApiMapLayer.safeParse({
          id: o["id"],
          name: o["name"] ?? "",
          type: o["type"],
          url: o["url"],
          wmsLayers: o["wmsLayers"] ?? undefined,
          category: o["group"] ?? undefined,
          maxZoom: o["maxZoom"] ?? undefined,
          visible: o["visible"] ?? true,
          opacity: o["opacity"] ?? 1,
          color: o["color"] ?? "#3b82f6",
        });
        return parsed.success ? [parsed.data] : [];
      }),
    drawings: list(s["drawings"]).flatMap((d) => {
      const parsed = ApiDrawing.safeParse(d);
      return parsed.success ? [parsed.data] : [];
    }),
    bookmarks: list(s["bookmarks"]).flatMap((b) => {
      const parsed = ApiBookmark.safeParse(b);
      return parsed.success ? [parsed.data] : [];
    }),
    view: view?.success ? view.data : null,
  };
}

/**
 * Build the website's map state from what the phone sent. Layers the phone
 * cannot show (files imported on the website) and website-only layer settings
 * are carried over from the stored state, so a save from the phone loses nothing.
 */
export function toWebState(phone: ApiMapStateValue, stored: unknown): Obj {
  const before = list(isObj(stored) ? stored["overlays"] : undefined);
  const byId = new Map(before.map((o) => [String(o["id"]), o]));
  const overlays: Obj[] = phone.layers.map((layer) => {
    const kept = byId.get(layer.id);
    const next: Obj = {
      ...(kept && phoneCanShow(kept) ? kept : {}),
      id: layer.id,
      name: layer.name,
      type: layer.type,
      url: layer.url,
      visible: layer.visible,
      opacity: layer.opacity,
      color: layer.color,
    };
    if (layer.wmsLayers) next["wmsLayers"] = layer.wmsLayers;
    if (layer.category) next["group"] = layer.category;
    if (layer.maxZoom !== undefined) next["maxZoom"] = layer.maxZoom;
    return next;
  });
  const sent = new Set(phone.layers.map((l) => l.id));
  for (const o of before) if (!phoneCanShow(o) && !sent.has(String(o["id"]))) overlays.push(o);
  return {
    basemapId: phone.basemapId,
    overlays,
    drawings: phone.drawings,
    bookmarks: phone.bookmarks,
    view: phone.view,
  };
}
