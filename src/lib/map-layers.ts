import type * as GeoJSON from "geojson";

// SSR-safe shared map data: basemaps, overlay definitions, uploaded datasets.
// No browser-only imports here — safe to import from routes and the lazy map.

export interface BasemapDef {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  wmsLayers?: string;
}

export const BASEMAPS: BasemapDef[] = [
  {
    id: "canada-toporama",
    name: "Canada Topographic (NRCan)",
    url: "https://maps.geogratis.gc.ca/wms/toporama_en",
    wmsLayers: "WMS-Toporama",
    attribution: "Natural Resources Canada — Toporama, Open Government Licence – Canada",
    maxZoom: 18,
  },
  {
    id: "esri-imagery",
    name: "Satellite (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
  {
    id: "osm",
    name: "Streets (OSM)",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  {
    id: "esri-topo",
    name: "Topographic (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, DeLorme, NAVTEQ, USGS",
    maxZoom: 19,
  },
  {
    id: "esri-dark",
    name: "Dark Gray (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, DeLorme, NAVTEQ",
    maxZoom: 16,
  },
];

export type OverlayType = "esri-feature" | "esri-dynamic" | "wms" | "geojson" | "tile";

export interface OverlayLayer {
  id: string;
  name: string;
  type: OverlayType;
  /** Service URL for esri-* / wms / tile layers ({z}/{x}/{y} template for tile) */
  url?: string;
  /** WMS layer names (comma-separated) */
  wmsLayers?: string;
  /** GeoJSON payload for uploaded/fetched layers */
  geojson?: GeoJSON.GeoJSON;
  /** Attribution string for raster tile overlays */
  attribution?: string;
  maxZoom?: number;
  visible: boolean;
  opacity: number;
  color: string;
  builtin?: boolean;
}

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface TileOverlayDef {
  id: string;
  name: string;
  description: string;
  url: string;
  attribution: string;
  maxZoom: number;
  color: string;
}

/** OpenStreetMap raster tile layers usable as overlays on top of other data. */
export const OSM_TILE_OVERLAYS: TileOverlayDef[] = [
  {
    id: "osm-standard",
    name: "OSM Standard",
    description: "Roads, parks, buildings and labels — the classic OSM Carto style.",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19,
    color: "#7dd3fc",
  },
  {
    id: "osm-humanitarian",
    name: "OSM Humanitarian",
    description: "HOT style with strong emphasis on roads, paths and buildings.",
    url: "https://tile-a.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, tiles by <a href="https://www.hotosm.org/">HOT</a>`,
    maxZoom: 19,
    color: "#fca5a5",
  },
  {
    id: "osm-cyclosm",
    name: "CyclOSM (paths & parks)",
    description: "Cycle-oriented OSM rendering that highlights parks, trails and paths.",
    url: "https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, tiles by <a href="https://www.cyclosm.org/">CyclOSM</a>`,
    maxZoom: 18,
    color: "#86efac",
  },
  {
    id: "osm-topo",
    name: "OpenTopoMap (OSM relief)",
    description: "OSM data with contours and hillshading for terrain context.",
    url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, SRTM | tiles by <a href="https://opentopomap.org/">OpenTopoMap</a>`,
    maxZoom: 17,
    color: "#fdba74",
  },
];

export function tileOverlayToLayer(def: TileOverlayDef): OverlayLayer {
  return {
    id: def.id,
    name: def.name,
    type: "tile",
    url: def.url,
    attribution: def.attribution,
    maxZoom: def.maxZoom,
    visible: true,
    opacity: 0.75,
    color: def.color,
  };
}


export const STARTER_LAYERS: OverlayLayer[] = [
  {
    id: "canada-boundaries",
    name: "Canada Boundaries (NRCan)",
    type: "wms",
    url: "https://maps.geogratis.gc.ca/wms/toporama_en",
    wmsLayers: "boundaries",
    visible: false,
    opacity: 0.8,
    color: "#f59e0b",
    builtin: true,
  },
  {
    id: "canada-water",
    name: "Canada Lakes & Rivers (NRCan)",
    type: "wms",
    url: "https://maps.geogratis.gc.ca/wms/toporama_en",
    wmsLayers: "hydrography",
    visible: false,
    opacity: 0.8,
    color: "#38bdf8",
    builtin: true,
  },
  {
    id: "canada-weather-radar",
    name: "Canada Weather Radar (ECCC)",
    type: "wms",
    url: "https://geo.weather.gc.ca/geomet",
    wmsLayers: "RADAR_1KM_RRAI",
    visible: true,
    opacity: 0.7,
    color: "#22c55e",
    builtin: true,
  },
  {
    id: "world-countries",
    name: "World Countries",
    type: "geojson",
    url: "https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json",
    visible: false,
    opacity: 0.8,
    color: "#f59e0b",
    builtin: true,
  },
  {
    id: "world-cities",
    name: "World Cities",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Cities/FeatureServer/0",
    visible: false,
    opacity: 1,
    color: "#38bdf8",
    builtin: true,
  },
];

const STORAGE_KEY = "gis-viewer-uploads-v1";

export interface StoredUpload {
  id: string;
  name: string;
  color: string;
  geojson: GeoJSON.GeoJSON;
}

export function loadStoredUploads(): StoredUpload[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredUploads(uploads: StoredUpload[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads));
  } catch {
    // storage full — ignore, layer still works for the session
  }
}

/** Detect layer type from a pasted service URL. */
export function detectServiceType(url: string): OverlayType | null {
  const u = url.toLowerCase();
  if (u.includes("{z}") && u.includes("{x}") && u.includes("{y}")) return "tile";
  if (u.includes("featureserver")) return "esri-feature";
  if (u.includes("mapserver")) return "esri-dynamic";
  if (u.includes("wms") || u.includes("service=wms")) return "wms";
  return null;
}

export const UPLOAD_COLORS = [
  "#f43f5e",
  "#f59e0b",
  "#22c55e",
  "#38bdf8",
  "#a78bfa",
  "#fb7185",
  "#34d399",
  "#fbbf24",
];
