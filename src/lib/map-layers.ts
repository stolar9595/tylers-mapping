import type * as GeoJSON from "geojson";

// SSR-safe shared map data: basemaps, overlay definitions, uploaded datasets.
// No browser-only imports here — safe to import from routes and the lazy map.

export interface BasemapDef {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  /** Deepest zoom the provider serves; deeper zooms upscale these tiles. */
  maxNativeZoom?: number;
  wmsLayers?: string;
}

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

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
  {
    id: "esri-streets",
    name: "Streets (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, HERE, Garmin, USGS, NRCan",
    maxZoom: 19,
  },
  {
    id: "esri-natgeo",
    name: "National Geographic (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — National Geographic, Esri, Garmin, HERE, NRCan",
    maxZoom: 19,
    maxNativeZoom: 12,
  },
  {
    id: "esri-light",
    name: "Light Gray (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, HERE, Garmin",
    maxZoom: 19,
    maxNativeZoom: 16,
  },
  {
    id: "opentopomap",
    name: "OpenTopoMap (contours)",
    url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, SRTM | tiles by <a href="https://opentopomap.org/">OpenTopoMap</a>`,
    maxZoom: 19,
    maxNativeZoom: 17,
  },
  {
    id: "cyclosm",
    name: "Trails & Cycling (CyclOSM)",
    url: "https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, tiles by <a href="https://www.cyclosm.org/">CyclOSM</a>`,
    maxZoom: 19,
    maxNativeZoom: 18,
  },
  {
    id: "osm-hot",
    name: "Humanitarian (OSM)",
    url: "https://tile-a.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    attribution: `${OSM_ATTRIBUTION}, tiles by <a href="https://www.hotosm.org/">HOT</a>`,
    maxZoom: 19,
  },
  {
    id: "esri-relief",
    name: "Shaded Relief (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, USGS",
    maxZoom: 19,
    maxNativeZoom: 13,
  },
  {
    id: "esri-terrain",
    name: "Terrain (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — Esri, USGS, NOAA",
    maxZoom: 19,
    maxNativeZoom: 9,
  },
  {
    id: "esri-physical",
    name: "Physical (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — US National Park Service",
    maxZoom: 19,
    maxNativeZoom: 8,
  },
  {
    id: "esri-ocean",
    name: "Oceans (Esri)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — GEBCO, NOAA, Garmin, Esri",
    maxZoom: 19,
    maxNativeZoom: 10,
  },
  {
    id: "gebco-ocean",
    name: "Ocean Depths (GEBCO)",
    url: "https://wms.gebco.net/mapserv",
    wmsLayers: "GEBCO_LATEST",
    attribution: "GEBCO Compilation Group — GEBCO Grid",
    maxZoom: 19,
  },
  {
    id: "nasa-blue-marble",
    name: "Blue Marble (NASA)",
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg",
    attribution: "NASA EOSDIS GIBS — Blue Marble",
    maxZoom: 19,
    maxNativeZoom: 8,
  },
  {
    id: "nasa-night",
    name: "Earth at Night (NASA)",
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png",
    attribution: "NASA EOSDIS GIBS — Black Marble 2016",
    maxZoom: 19,
    maxNativeZoom: 8,
  },
];

export type OverlayType = "esri-feature" | "esri-dynamic" | "wms" | "geojson" | "tile";

export interface OverlayLayer {
  group?: string;
  weight?: number;
  radius?: number;
  /** Fill strength of polygons, 0–1; 0.25 when unset. */
  fillOpacity?: number;
  arcFilter?: import("./arcgis").ArcFilter;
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
    id: "canada-hillshade",
    name: "Canada Terrain Hillshade (HRDEM)",
    type: "wms",
    url: "https://datacube.services.geo.ca/ows/elevation?version=1.3.0",
    wmsLayers: "dtm-hillshade",
    visible: false,
    opacity: 0.6,
    color: "#a8a29e",
    builtin: true,
  },
  {
    id: "canada-protected-areas",
    name: "Canada Protected Areas (ECCC)",
    type: "esri-dynamic",
    url: "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer",
    visible: false,
    opacity: 0.7,
    color: "#4ade80",
    builtin: true,
  },
  {
    id: "world-earthquakes",
    name: "Earthquakes — Past Week (USGS)",
    type: "geojson",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson",
    visible: false,
    opacity: 0.9,
    color: "#f43f5e",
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

export interface StoredUpload {
  id: string;
  name: string;
  color: string;
  geojson: GeoJSON.GeoJSON;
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
