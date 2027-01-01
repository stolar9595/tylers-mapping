// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface CreateMapInput {
  name: string;
  collection: string | null;
  state: {
    basemapId: string;
    /**
     * @maxItems 300
     */
    layers: {
      id: string;
      name: string;
      type: "tile" | "wms" | "esri-feature" | "esri-dynamic" | "geojson";
      url: string;
      wmsLayers?: string;
      category?: string;
      maxZoom?: number;
      visible: boolean;
      opacity: number;
      color: string;
    }[];
    /**
     * @maxItems 2000
     */
    drawings: {
      id: string;
      kind: "line" | "area" | "note";
      /**
       * @maxItems 20000
       */
      points: number[][];
      label?: string;
      note?: string;
      color?: string;
      showLabel?: boolean;
    }[];
    /**
     * @maxItems 200
     */
    bookmarks: {
      lat: number;
      lng: number;
      zoom: number;
      name: string;
    }[];
    view: {
      lat: number;
      lng: number;
      zoom: number;
    } | null;
  };
}
export interface CreateMapOutput {
  id: string;
  name: string;
  collection: string | null;
  updatedAt: string;
  basemapId: string;
  drawingCount: number;
  state: {
    basemapId: string;
    /**
     * @maxItems 300
     */
    layers: {
      id: string;
      name: string;
      type: "tile" | "wms" | "esri-feature" | "esri-dynamic" | "geojson" | "__unknown__";
      url: string;
      wmsLayers?: string;
      category?: string;
      maxZoom?: number;
      visible: boolean;
      opacity: number;
      color: string;
    }[];
    /**
     * @maxItems 2000
     */
    drawings: {
      id: string;
      kind: "line" | "area" | "note" | "__unknown__";
      /**
       * @maxItems 20000
       */
      points: number[][];
      label?: string;
      note?: string;
      color?: string;
      showLabel?: boolean;
    }[];
    /**
     * @maxItems 200
     */
    bookmarks: {
      lat: number;
      lng: number;
      zoom: number;
      name: string;
    }[];
    view: {
      lat: number;
      lng: number;
      zoom: number;
    } | null;
  };
}
export function createMap(input: CreateMapInput): Promise<CreateMapOutput> {
  return api.post<CreateMapOutput>(`/api/public/maps`, input).then((data) => _knownEnums(data, {"props":{"state":{"props":{"layers":{"items":{"props":{"type":{"enum":["tile","wms","esri-feature","esri-dynamic","geojson"]}}}},"drawings":{"items":{"props":{"kind":{"enum":["line","area","note"]}}}}}}}}) as CreateMapOutput);
}

export interface DeleteMapInput {
  id: string;
}
export interface DeleteMapOutput {
  id: string;
}
export function deleteMap(input: DeleteMapInput): Promise<DeleteMapOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteMapOutput>(`/api/public/maps/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetMapInput {
  id: string;
}
export interface GetMapOutput {
  id: string;
  name: string;
  collection: string | null;
  updatedAt: string;
  basemapId: string;
  drawingCount: number;
  state: {
    basemapId: string;
    /**
     * @maxItems 300
     */
    layers: {
      id: string;
      name: string;
      type: "tile" | "wms" | "esri-feature" | "esri-dynamic" | "geojson" | "__unknown__";
      url: string;
      wmsLayers?: string;
      category?: string;
      maxZoom?: number;
      visible: boolean;
      opacity: number;
      color: string;
    }[];
    /**
     * @maxItems 2000
     */
    drawings: {
      id: string;
      kind: "line" | "area" | "note" | "__unknown__";
      /**
       * @maxItems 20000
       */
      points: number[][];
      label?: string;
      note?: string;
      color?: string;
      showLabel?: boolean;
    }[];
    /**
     * @maxItems 200
     */
    bookmarks: {
      lat: number;
      lng: number;
      zoom: number;
      name: string;
    }[];
    view: {
      lat: number;
      lng: number;
      zoom: number;
    } | null;
  };
}
export function getMap(input: GetMapInput): Promise<GetMapOutput> {
  const { id, ...rest } = input;
  return api.get<GetMapOutput>(`/api/public/maps/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"state":{"props":{"layers":{"items":{"props":{"type":{"enum":["tile","wms","esri-feature","esri-dynamic","geojson"]}}}},"drawings":{"items":{"props":{"kind":{"enum":["line","area","note"]}}}}}}}}) as GetMapOutput);
}

export interface ListMapsOutput {
  maps: {
    id: string;
    name: string;
    collection: string | null;
    updatedAt: string;
    basemapId: string;
    drawingCount: number;
  }[];
}
export function listMaps(): Promise<ListMapsOutput> {
  return api.get<ListMapsOutput>(`/api/public/maps`);
}

export interface UpdateMapInput {
  id: string;
  name?: string;
  collection?: string | null;
  state?: {
    basemapId: string;
    /**
     * @maxItems 300
     */
    layers: {
      id: string;
      name: string;
      type: "tile" | "wms" | "esri-feature" | "esri-dynamic" | "geojson";
      url: string;
      wmsLayers?: string;
      category?: string;
      maxZoom?: number;
      visible: boolean;
      opacity: number;
      color: string;
    }[];
    /**
     * @maxItems 2000
     */
    drawings: {
      id: string;
      kind: "line" | "area" | "note";
      /**
       * @maxItems 20000
       */
      points: number[][];
      label?: string;
      note?: string;
      color?: string;
      showLabel?: boolean;
    }[];
    /**
     * @maxItems 200
     */
    bookmarks: {
      lat: number;
      lng: number;
      zoom: number;
      name: string;
    }[];
    view: {
      lat: number;
      lng: number;
      zoom: number;
    } | null;
  };
}
export interface UpdateMapOutput {
  id: string;
  name: string;
  collection: string | null;
  updatedAt: string;
  basemapId: string;
  drawingCount: number;
  state: {
    basemapId: string;
    /**
     * @maxItems 300
     */
    layers: {
      id: string;
      name: string;
      type: "tile" | "wms" | "esri-feature" | "esri-dynamic" | "geojson" | "__unknown__";
      url: string;
      wmsLayers?: string;
      category?: string;
      maxZoom?: number;
      visible: boolean;
      opacity: number;
      color: string;
    }[];
    /**
     * @maxItems 2000
     */
    drawings: {
      id: string;
      kind: "line" | "area" | "note" | "__unknown__";
      /**
       * @maxItems 20000
       */
      points: number[][];
      label?: string;
      note?: string;
      color?: string;
      showLabel?: boolean;
    }[];
    /**
     * @maxItems 200
     */
    bookmarks: {
      lat: number;
      lng: number;
      zoom: number;
      name: string;
    }[];
    view: {
      lat: number;
      lng: number;
      zoom: number;
    } | null;
  };
}
export function updateMap(input: UpdateMapInput): Promise<UpdateMapOutput> {
  const { id, ...rest } = input;
  return api.put<UpdateMapOutput>(`/api/public/maps/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"state":{"props":{"layers":{"items":{"props":{"type":{"enum":["tile","wms","esri-feature","esri-dynamic","geojson"]}}}},"drawings":{"items":{"props":{"kind":{"enum":["line","area","note"]}}}}}}}}) as UpdateMapOutput);
}
