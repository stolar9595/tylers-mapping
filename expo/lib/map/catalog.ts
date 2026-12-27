import type { LayerType, MapLayer } from "./sources";

export interface Dataset {
  id: string;
  name: string;
  category: string;
  type: LayerType;
  url: string;
  wmsLayers?: string;
  color: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  Weather: "#22c55e",
  Boundaries: "#f59e0b",
  Water: "#38bdf8",
  Terrain: "#a8a29e",
  Environment: "#4ade80",
  Hazards: "#f43f5e",
  Geology: "#a78bfa",
  Transport: "#fb7185",
  Communities: "#fbbf24",
  Recreation: "#34d399",
  Imagery: "#7dd3fc",
};

const TOPO = "https://maps.geogratis.gc.ca/wms/toporama_en";
const GEOMET = "https://geo.weather.gc.ca/geomet";
const NRCAN = "https://maps-cartes.services.geo.ca/server_serveur/rest/services";
const STATCAN = "https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer";
const CLSS = "https://proxyinternet.nrcan-rncan.gc.ca/arcgis/rest/services/CLSS-SATC/CLSS_Administrative_Boundaries/MapServer";
const HRDEM = "https://datacube.services.geo.ca/ows/elevation?version=1.3.0";
const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi";
const LIVING = "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services";
const NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";
const ARC = "https://server.arcgisonline.com/ArcGIS/rest/services";

type Row = [name: string, category: string, type: LayerType, url: string, wmsLayers?: string];

// The public datasets from the Tylers Mapping catalog, Canada first.
const ROWS: Row[] = [
  ["Canada Weather Radar — Rain", "Weather", "wms", GEOMET, "RADAR_1KM_RRAI"],
  ["Canada Weather Radar — Snow", "Weather", "wms", GEOMET, "RADAR_1KM_RSNO"],
  ["Canada Weather Radar Coverage", "Weather", "wms", GEOMET, "RADAR_COVERAGE_RRAI.INV"],
  ["Canada Current Weather Conditions", "Weather", "wms", GEOMET, "CURRENT_CONDITIONS"],
  ["Canada Temperature Forecast", "Weather", "wms", GEOMET, "GDPS_15km_AirTemp_2m"],
  ["Canada Precipitation Forecast", "Weather", "wms", GEOMET, "GDPS_15km_Precip-Accum3h"],
  ["Canada Cloud Cover Forecast", "Weather", "wms", GEOMET, "GDPS_15km_TotalCloudCover"],
  ["Canada Wind Speed Forecast", "Weather", "wms", GEOMET, "GDPS_15km_WindSpeed_10m"],
  ["Canada Snow Depth Forecast", "Weather", "wms", GEOMET, "GDPS_15km_SnowDepth"],
  ["Canada UV Index Forecast", "Weather", "wms", GEOMET, "GDPS_15km_UVIndex"],
  ["US Weather Radar Mosaic", "Weather", "wms", "https://nowcoast.noaa.gov/geoserver/observations/weather_radar/ows", "base_reflectivity_mosaic"],
  ["Active Hurricanes & Tropical Cyclones", "Weather", "esri-dynamic", "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer"],
  ["Sea Surface Temperature", "Weather", "wms", GIBS, "GHRSST_L4_MUR_Sea_Surface_Temperature"],

  ["Canada Administrative Boundaries", "Boundaries", "wms", TOPO, "boundaries"],
  ["Canada Provinces & Territories", "Boundaries", "esri-dynamic", `${STATCAN}/0`],
  ["Canada Census Divisions", "Boundaries", "esri-dynamic", `${STATCAN}/4`],
  ["Canada Census Metropolitan Areas (2021)", "Boundaries", "esri-dynamic", `${STATCAN}/6`],
  ["Canada Federal Electoral Districts (2023)", "Boundaries", "esri-dynamic", `${NRCAN}/ELECTIONS/FED_CA_2023_106_en/MapServer`],
  ["Canada Indigenous Lands", "Boundaries", "esri-dynamic", `${CLSS}/0`],
  ["Canada Time Zones", "Boundaries", "esri-dynamic", `${NRCAN}/NRCan/Time_Zones_Canada_en/MapServer/0`],
  ["Canada Place Names", "Boundaries", "wms", TOPO, "feature_names"],
  ["World Countries", "Boundaries", "esri-feature", `${LIVING}/World_Countries/FeatureServer/0`],
  ["World Continents", "Boundaries", "esri-feature", `${LIVING}/World_Continents/FeatureServer/0`],
  ["World Cities", "Boundaries", "esri-feature", `${LIVING}/World_Cities/FeatureServer/0`],
  ["World Urban Areas", "Boundaries", "esri-feature", `${LIVING}/World_Urban_Areas/FeatureServer/0`],
  ["World Time Zones", "Boundaries", "esri-feature", `${LIVING}/World_Time_Zones/FeatureServer/0`],
  ["World States & Provinces", "Boundaries", "geojson", `${NE}/ne_50m_admin_1_states_provinces.geojson`],
  ["World Populated Places", "Boundaries", "geojson", `${NE}/ne_50m_populated_places_simple.geojson`],
  ["World Place Names & Borders", "Boundaries", "tile", `${ARC}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
  ["USA States (Generalized)", "Boundaries", "esri-feature", `${LIVING}/USA_States_Generalized_Boundaries/FeatureServer/0`],
  ["USA Counties (Generalized)", "Boundaries", "esri-feature", `${LIVING}/USA_Counties_Generalized_Boundaries/FeatureServer/0`],

  ["Canada Lakes & Rivers", "Water", "wms", TOPO, "hydrography"],
  ["Ocean Depths (GEBCO)", "Water", "wms", "https://wms.gebco.net/mapserv", "GEBCO_LATEST"],
  ["USGS National Hydrography", "Water", "esri-dynamic", "https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer"],
  ["World Lakes", "Water", "geojson", `${NE}/ne_50m_lakes.geojson`],
  ["World Rivers", "Water", "geojson", `${NE}/ne_50m_rivers_lake_centerlines.geojson`],

  ["Canada Terrain Hillshade (HRDEM)", "Terrain", "wms", HRDEM, "dtm-hillshade"],
  ["Canada Surface Hillshade (HRDEM)", "Terrain", "wms", HRDEM, "dsm-hillshade"],
  ["Canada Elevation (HRDEM)", "Terrain", "wms", HRDEM, "dtm"],
  ["Canada Terrain & Contours", "Terrain", "wms", TOPO, "hypsography"],
  ["World Hillshade", "Terrain", "tile", "https://services.arcgisonline.com/arcgis/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}"],

  ["Canada Protected & Conserved Areas", "Environment", "esri-dynamic", "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer"],
  ["Canada National Parks", "Environment", "esri-dynamic", `${CLSS}/1`],
  ["Canada Land Cover 2020", "Environment", "wms", "https://datacube.services.geo.ca/ows/landcover?version=1.3.0", "landcover-2020"],
  ["Canada Vegetation", "Environment", "wms", TOPO, "vegetation"],
  ["Canada Vegetation Zones", "Environment", "esri-dynamic", `${NRCAN}/NRCan/vegetation_zones_of_canada_2020_en/MapServer`],
  ["Canada Permafrost", "Environment", "esri-dynamic", `${NRCAN}/NRCan/permafrost_atlas_of_canada_en/MapServer/6`],
  ["Canada Plant Hardiness Zones", "Environment", "esri-dynamic", `${NRCAN}/NRCan/PlantHardiness_en/MapServer`],
  ["Canada Air Quality Health Index", "Environment", "wms", GEOMET, "AQHI-OBS"],
  ["Canada Fine Particulate Pollution (PM2.5)", "Environment", "wms", GEOMET, "RAQDPS.SFC_PM2.5"],
  ["Canada Radiation Monitoring Stations", "Environment", "esri-dynamic", `${NRCAN}/HC/stations_en/MapServer`],
  ["US Air Quality Contours (AirNow)", "Environment", "esri-feature", "https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/AirNowLatestContoursCombined/FeatureServer/0"],
  ["World Glaciers", "Environment", "geojson", `${NE}/ne_50m_glaciated_areas.geojson`],

  ["Canada Wildfire Smoke Forecast", "Hazards", "wms", GEOMET, "RAQDPS.Sfc_PM2.5-WildfireSmokePlume"],
  ["Canada Flood Map Inventory", "Hazards", "esri-dynamic", `${NRCAN}/NRCan/canada_flood_map_inventory_en/MapServer/0`],
  ["Canada Earthquakes 1980–2020", "Hazards", "esri-dynamic", `${NRCAN}/NRCan/earthquakes_en/MapServer`],
  ["Canada Fatal Landslides", "Hazards", "esri-dynamic", `${NRCAN}/NRCan/Historical_landslides_with_fatalities_en/MapServer`],
  ["Canadian Disaster Database", "Hazards", "esri-dynamic", `${NRCAN}/PS/canadian_disasters_en/MapServer`],
  ["Earthquakes — Past Week (M2.5+)", "Hazards", "geojson", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"],
  ["Earthquakes — Past Month (M4.5+)", "Hazards", "geojson", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson"],
  ["Recent Earthquakes (live)", "Hazards", "esri-feature", "https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/USGS_Seismic_Data_v1/FeatureServer/0"],
  ["Satellite Fire Detections", "Hazards", "wms", GIBS, "MODIS_Combined_Thermal_Anomalies_All"],

  ["Canada Bedrock Geology", "Geology", "esri-dynamic", `${NRCAN}/NRCan/gsc_bedrock_geology_en/MapServer/1`],
  ["Canada Surficial Geology", "Geology", "esri-dynamic", `${NRCAN}/NRCan/gsc_surficial_geology_en/MapServer/1`],
  ["Geological Map of Canada", "Geology", "esri-dynamic", `${NRCAN}/NRCan/geological_map_canada_wheeler_en/MapServer`],
  ["Canada Critical Minerals", "Geology", "esri-dynamic", `${NRCAN}/NRCan/critical_minerals_en/MapServer`],
  ["Tectonic Plate Boundaries", "Geology", "geojson", "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json"],

  ["Canada National Highway System", "Transport", "esri-dynamic", `${NRCAN}/TC/canada_national_highway_system_en/MapServer`],
  ["Canada Road Network", "Transport", "wms", TOPO, "road_network"],
  ["Canada Railway Network", "Transport", "wms", TOPO, "railway"],
  ["Canadian Road Network (StatCan)", "Transport", "esri-dynamic", "https://geo.statcan.gc.ca/geo_wa/rest/services/2026/Generalized_Road_Network_File/MapServer"],
  ["World Roads & Transportation", "Transport", "tile", `${ARC}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`],
  ["World Airports", "Transport", "geojson", `${NE}/ne_10m_airports.geojson`],
  ["World Ports", "Transport", "geojson", `${NE}/ne_10m_ports.geojson`],

  ["Canada Remote Communities", "Communities", "esri-dynamic", `${NRCAN}/NRCan/remote_communities_2025_en/MapServer/0`],
  ["Indigenous Place Names of Canada", "Communities", "esri-dynamic", `${NRCAN}/NRCan/indigenous_place_names_en/MapServer`],

  ["Hiking Trails", "Recreation", "tile", "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png"],
  ["Cycling Routes", "Recreation", "tile", "https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png"],
  ["Ski Slopes & Trails", "Recreation", "tile", "https://tile.waymarkedtrails.org/slopes/{z}/{x}/{y}.png"],

  ["Blue Marble", "Imagery", "wms", GIBS, "BlueMarble_ShadedRelief_Bathymetry"],
  ["Earth at Night", "Imagery", "wms", GIBS, "VIIRS_Black_Marble"],
  ["USGS National Map — Topo", "Imagery", "esri-dynamic", "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer"],
];

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const DATASETS: Dataset[] = ROWS.map(([name, category, type, url, wmsLayers]) => ({
  id: slug(name),
  name,
  category,
  type,
  url,
  wmsLayers,
  color: CATEGORY_COLORS[category] ?? "#38bdf8",
}));

export const CATEGORIES: string[] = Array.from(new Set(DATASETS.map((d) => d.category)));

export function datasetToLayer(d: Dataset): MapLayer {
  return {
    id: d.id,
    name: d.name,
    type: d.type,
    url: d.url,
    wmsLayers: d.wmsLayers,
    category: d.category,
    visible: true,
    opacity: d.type === "tile" || d.type === "wms" ? 0.75 : 0.85,
    color: d.color,
  };
}

const starter = (id: string, visible: boolean) => ({ ...datasetToLayer(DATASETS.find((d) => d.id === id)!), visible });

/** What a new map starts with: live radar on, a few Canadian layers ready to switch on. */
export function starterLayers(): MapLayer[] {
  return [
    starter("canada-weather-radar-rain", true),
    starter("canada-administrative-boundaries", false),
    starter("canada-lakes-rivers", false),
    starter("canada-protected-conserved-areas", false),
    starter("earthquakes-past-week-m2-5", false),
  ];
}
