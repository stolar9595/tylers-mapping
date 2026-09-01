import type * as GeoJSON from "geojson";

// SSR-safe shared map data: basemaps, overlay definitions, uploaded datasets.
// No browser-only imports here — safe to import from routes and the lazy map.

export interface BasemapDef {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
}

export const BASEMAPS: BasemapDef[] = [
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

export type OverlayType = "esri-feature" | "esri-dynamic" | "wms" | "geojson";

export interface OverlayLayer {
  id: string;
  name: string;
  type: OverlayType;
  /** Service URL for esri-* / wms layers */
  url?: string;
  /** WMS layer names (comma-separated) */
  wmsLayers?: string;
  /** GeoJSON payload for uploaded/fetched layers */
  geojson?: GeoJSON.GeoJSON;
  visible: boolean;
  opacity: number;
  color: string;
  builtin?: boolean;
}

export const STARTER_LAYERS: OverlayLayer[] = [
  {
    id: "world-countries",
    name: "World Countries",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Countries_(Generalized)/FeatureServer/0",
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
  {
    id: "usgs-earthquakes",
    name: "Earthquakes (24h, USGS)",
    type: "geojson",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson",
    visible: true,
    opacity: 0.9,
    color: "#f43f5e",
    builtin: true,
  },
  {
    id: "noaa-radar",
    name: "US Weather Radar (WMS)",
    type: "wms",
    url: "https://nowcoast.noaa.gov/geoserver/observations/weather_radar/ows",
    wmsLayers: "base_reflectivity_mosaic",
    visible: false,
    opacity: 0.7,
    color: "#22c55e",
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
