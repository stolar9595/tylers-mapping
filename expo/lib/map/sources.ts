import { tileBounds } from "./geo";

export type LayerType = "esri-feature" | "esri-dynamic" | "wms" | "geojson" | "tile";

export interface BasemapDef {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  /** Deepest zoom the provider serves; deeper zooms enlarge these tiles. */
  maxNativeZoom?: number;
  wmsLayers?: string;
}

export interface MapLayer {
  id: string;
  name: string;
  type: LayerType;
  url: string;
  wmsLayers?: string;
  category?: string;
  maxZoom?: number;
  visible: boolean;
  opacity: number;
  color: string;
}

const OSM = "© OpenStreetMap contributors";
const ARC = "https://server.arcgisonline.com/ArcGIS/rest/services";

export const BASEMAPS: BasemapDef[] = [
  { id: "osm", name: "Streets", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: OSM, maxZoom: 19 },
  { id: "canada-toporama", name: "Canada Topo", url: "https://maps.geogratis.gc.ca/wms/toporama_en", wmsLayers: "WMS-Toporama", attribution: "Natural Resources Canada, Toporama", maxZoom: 18 },
  { id: "esri-imagery", name: "Satellite", url: `${ARC}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, Maxar, Earthstar Geographics", maxZoom: 19 },
  { id: "esri-topo", name: "Topographic", url: `${ARC}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, USGS, NRCan", maxZoom: 19 },
  { id: "esri-streets", name: "Esri Streets", url: `${ARC}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, HERE, Garmin, NRCan", maxZoom: 19 },
  { id: "esri-dark", name: "Dark", url: `${ARC}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, HERE, Garmin", maxZoom: 19, maxNativeZoom: 16 },
  { id: "esri-light", name: "Light", url: `${ARC}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, HERE, Garmin", maxZoom: 19, maxNativeZoom: 16 },
  { id: "esri-natgeo", name: "NatGeo", url: `${ARC}/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}`, attribution: "National Geographic, Esri", maxZoom: 19, maxNativeZoom: 12 },
  { id: "opentopomap", name: "Contours", url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png", attribution: `${OSM}, SRTM, OpenTopoMap`, maxZoom: 19, maxNativeZoom: 17 },
  { id: "cyclosm", name: "Trails", url: "https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png", attribution: `${OSM}, CyclOSM`, maxZoom: 19, maxNativeZoom: 18 },
  { id: "esri-relief", name: "Relief", url: `${ARC}/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, USGS", maxZoom: 19, maxNativeZoom: 13 },
  { id: "esri-ocean", name: "Oceans", url: `${ARC}/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}`, attribution: "Esri, GEBCO, NOAA", maxZoom: 19, maxNativeZoom: 10 },
  { id: "nasa-blue-marble", name: "Blue Marble", url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg", attribution: "NASA EOSDIS GIBS", maxZoom: 19, maxNativeZoom: 8 },
  { id: "nasa-night", name: "Night", url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png", attribution: "NASA EOSDIS GIBS, Black Marble", maxZoom: 19, maxNativeZoom: 8 },
];

export function basemapById(id: string): BasemapDef {
  return BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0]!;
}

/** Anything drawn as square map tiles: a basemap or a picture layer. */
export interface RasterSource {
  type: LayerType;
  url: string;
  wmsLayers?: string;
}

export function basemapSource(b: BasemapDef): RasterSource {
  return { type: b.wmsLayers ? "wms" : "tile", url: b.url, wmsLayers: b.wmsLayers };
}

/** True when a layer is drawn from pictures the service renders, not from shapes the app draws. */
export function isRaster(layer: { type: LayerType; url: string }): boolean {
  if (layer.type === "tile" || layer.type === "wms" || layer.type === "esri-dynamic") return true;
  return layer.type === "esri-feature" && /\/MapServer(\/\d+)?\/?$/i.test(layer.url);
}

/** The picture address for one map tile of a source. */
export function tileUrl(source: RasterSource, x: number, y: number, z: number): string {
  if (source.type === "tile") {
    return source.url.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
  }
  const bbox = tileBounds(x, y, z).join(",");
  if (source.type === "wms") {
    const [base, query = ""] = source.url.split("?");
    const version = /version=1\.3/i.test(query) ? "1.3.0" : "1.1.1";
    const srs = version === "1.3.0" ? "crs" : "srs";
    return (
      `${base}?service=WMS&request=GetMap&version=${version}&layers=${encodeURIComponent(source.wmsLayers ?? "")}` +
      `&styles=&format=image%2Fpng&transparent=true&${srs}=EPSG%3A3857&bbox=${bbox}&width=256&height=256`
    );
  }
  // ArcGIS map service: the whole service, or one sublayer when the address ends in its number.
  const match = /^(.*\/MapServer)(?:\/(\d+))?\/?$/i.exec(source.url);
  const base = match?.[1] ?? source.url;
  const layers = match?.[2] ? `&layers=show%3A${match[2]}` : "";
  return `${base}/export?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=512%2C512&dpi=192&format=png32&transparent=true${layers}&f=image`;
}
