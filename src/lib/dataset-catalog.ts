import type { OverlayLayer, OverlayType } from "./map-layers";

// Curated catalog of public GIS services (no API key required).
// SSR-safe: plain data + localStorage helpers guarded for the server.

export interface CatalogDataset {
  id: string;
  name: string;
  provider: string;
  category: string;
  description: string;
  type: OverlayType;
  url: string;
  wmsLayers?: string;
  color: string;
}

export const DATASET_CATALOG: CatalogDataset[] = [
  {
    id: "cat-world-countries",
    name: "World Countries",
    provider: "Esri Living Atlas",
    category: "Boundaries",
    description: "Generalized country polygons with names and ISO codes.",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Countries/FeatureServer/0",
    color: "#f59e0b",
  },
  {
    id: "cat-world-cities",
    name: "World Cities",
    provider: "Esri Living Atlas",
    category: "Boundaries",
    description: "Populated places worldwide with population and status attributes.",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Cities/FeatureServer/0",
    color: "#38bdf8",
  },
  {
    id: "cat-us-states",
    name: "USA States (Generalized)",
    provider: "Esri Living Atlas",
    category: "Boundaries",
    description: "State boundaries with census population attributes.",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_States_Generalized/FeatureServer/0",
    color: "#a78bfa",
  },
  {
    id: "cat-us-counties",
    name: "USA Counties (Generalized)",
    provider: "Esri Living Atlas",
    category: "Boundaries",
    description: "County polygons for the United States with FIPS codes.",
    type: "esri-feature",
    url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized/FeatureServer/0",
    color: "#c084fc",
  },
  {
    id: "cat-eq-day",
    name: "Earthquakes — Past 24 Hours",
    provider: "USGS",
    category: "Hazards",
    description: "Live global earthquake feed for the last day, all magnitudes.",
    type: "geojson",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson",
    color: "#f43f5e",
  },
  {
    id: "cat-eq-week",
    name: "Earthquakes — Past 7 Days (M2.5+)",
    provider: "USGS",
    category: "Hazards",
    description: "Weekly earthquake feed filtered to magnitude 2.5 and above.",
    type: "geojson",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson",
    color: "#fb7185",
  },
  {
    id: "cat-volcanoes",
    name: "Significant Volcanic Eruptions",
    provider: "NOAA NCEI",
    category: "Hazards",
    description: "Historical eruption records with dates, VEI and impacts.",
    type: "esri-feature",
    url: "https://gis.ngdc.noaa.gov/arcgis/rest/services/hazards/Significant_Volcanic_Eruptions/MapServer/0",
    color: "#fbbf24",
  },
  {
    id: "cat-radar",
    name: "US Weather Radar Mosaic",
    provider: "NOAA nowCOAST",
    category: "Weather",
    description: "Base reflectivity radar mosaic over the continental US.",
    type: "wms",
    url: "https://nowcoast.noaa.gov/geoserver/observations/weather_radar/ows",
    wmsLayers: "base_reflectivity_mosaic",
    color: "#22c55e",
  },
  {
    id: "cat-hurricanes",
    name: "Active Hurricanes & Tropical Cyclones",
    provider: "NOAA nowCOAST",
    category: "Weather",
    description: "Current tropical cyclone forecast tracks and positions.",
    type: "esri-dynamic",
    url: "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer",
    color: "#34d399",
  },
  {
    id: "cat-wildfire-perimeters",
    name: "Current Wildfire Perimeters",
    provider: "NIFC",
    category: "Hazards",
    description: "Interagency wildfire perimeter polygons for active US fires.",
    type: "esri-feature",
    url: "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0",
    color: "#f97316",
  },
  {
    id: "cat-usgs-topo",
    name: "USGS National Map — Topo",
    provider: "USGS",
    category: "Basemaps & Imagery",
    description: "US Topo raster map service from The National Map.",
    type: "esri-dynamic",
    url: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer",
    color: "#94a3b8",
  },
  {
    id: "cat-usgs-hydro",
    name: "USGS National Hydrography",
    provider: "USGS",
    category: "Water",
    description: "Rivers, streams and waterbodies from the NHD dataset.",
    type: "esri-dynamic",
    url: "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer",
    color: "#0ea5e9",
  },
  {
    id: "cat-protected-areas",
    name: "USA Protected Areas (PAD-US)",
    provider: "USGS GAP",
    category: "Environment",
    description: "Public lands and protected area boundaries across the US.",
    type: "esri-dynamic",
    url: "https://gis1.usgs.gov/arcgis/rest/services/padus4_0/Protection_Status/MapServer",
    color: "#4ade80",
  },
  {
    id: "cat-air-quality",
    name: "Air Quality Monitoring Sites",
    provider: "US EPA",
    category: "Environment",
    description: "AirNow monitoring station locations and current observations.",
    type: "esri-feature",
    url: "https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/AirNowLatestContoursCombined/FeatureServer/0",
    color: "#eab308",
  },
];

export const CATALOG_CATEGORIES = Array.from(
  new Set(DATASET_CATALOG.map((d) => d.category)),
).sort();

/** Turn a catalog entry into a map overlay definition. */
export function catalogToOverlay(dataset: CatalogDataset): OverlayLayer {
  const layer: OverlayLayer = {
    id: dataset.id,
    name: dataset.name,
    type: dataset.type,
    url: dataset.url,
    visible: true,
    opacity: 0.85,
    color: dataset.color,
  };
  if (dataset.wmsLayers) layer.wmsLayers = dataset.wmsLayers;
  return layer;
}

const CATALOG_STORAGE_KEY = "gis-viewer-catalog-v1";

/** Catalog dataset ids the user has added to the map (persisted). */
export function loadCatalogSelection(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function saveCatalogSelection(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage failures
  }
}
