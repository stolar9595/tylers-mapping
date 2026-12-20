import { z } from "zod";

export function safeServiceUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash) return false;
    return !Array.from(url.searchParams.keys()).some((key) =>
      /token|key|signature|password|credential|^sig$|^auth$/i.test(key),
    );
  } catch {
    return false;
  }
}

const fieldName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/);
export const filterSchema = z.object({
  field: fieldName,
  op: z.enum(["=", "<>", ">", "<", ">=", "<="]),
  value: z.union([z.string().min(1).max(256), z.number().finite()]),
});
export type ArcFilter = z.infer<typeof filterSchema>;

export function whereClause(filter: ArcFilter) {
  const { field, op, value } = filterSchema.parse(filter);
  const literal =
    typeof value === "number" ? String(value) : "'" + value.replaceAll("'", "''") + "'";
  return [field, op, literal].join(" ");
}

export function servicePath(raw: string) {
  if (!safeServiceUrl(raw)) return null;
  const url = new URL(raw);
  if (Array.from(url.searchParams.keys()).some((k) => k.toLowerCase() !== "f")) return null;
  const match = url.pathname.match(/^(.*\/(FeatureServer|MapServer))(?:\/(\d+))?\/*$/i);
  if (!match) return null;
  return {
    root: url.origin + match[1],
    feature: match[2]?.toLowerCase() === "featureserver",
    id: match[3] === undefined ? null : Number(match[3]),
  };
}

export function itemId(raw: string) {
  const valid = /^[a-f0-9]{32}$/i;
  if (valid.test(raw)) return raw;
  if (!safeServiceUrl(raw)) return null;
  const url = new URL(raw);
  if (!/(^|\.)arcgis\.com$/i.test(url.hostname)) return null;
  const id =
    url.searchParams.get("id") ??
    url.searchParams.get("webmap") ??
    url.pathname.match(/\/items\/([a-f0-9]{32})\/?$/i)?.[1];
  return id && valid.test(id) ? id : null;
}

async function metadata<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(endpoint + (endpoint.includes("?") ? "&" : "?") + "f=json", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    credentials: "omit",
  }).catch(() => {
    throw new Error("Cannot reach ArcGIS. Check the URL, connection and browser access.");
  });
  const body: unknown = await response.json().catch(() => null);
  const error = z.object({ error: z.object({ code: z.number() }) }).safeParse(body);
  const code = error.success ? error.data.error.code : response.status;
  if ([401, 403, 498, 499].includes(code))
    throw new Error("Access denied. Choose a public service without a token.");
  if (!response.ok || error.success)
    throw new Error("ArcGIS request failed (" + code + "). Check the service URL.");
  const data = schema.safeParse(body);
  if (!data.success) throw new Error("This endpoint did not return supported ArcGIS metadata.");
  return data.data;
}

const sublayer = z.object({
  id: z.number().int().nonnegative(),
  name: z.string(),
  type: z.string().optional(),
  subLayerIds: z.array(z.number()).nullish(),
});
const service = z.object({
  layers: z.array(sublayer).optional(),
  name: z.string().optional(),
  mapName: z.string().optional(),
  description: z.string().optional(),
  type: z.string().optional(),
  singleFusedMapCache: z.boolean().optional(),
  tileInfo: z.object({ spatialReference: z.object({ wkid: z.number() }) }).optional(),
});
export interface ArcChoice {
  name: string;
  url: string;
  type: "esri-feature" | "esri-dynamic" | "tile";
}

export async function discover(raw: string, signal: AbortSignal) {
  const item = itemId(raw);
  let title = "";
  if (item) {
    const endpoint = "https://www.arcgis.com/sharing/rest/content/items/" + item;
    const info = await metadata(
      endpoint,
      z.object({ title: z.string(), type: z.string(), url: z.string().nullish() }),
      signal,
    );
    title = info.title;
    if (info.type === "Web Map") {
      const data = await metadata(
        endpoint + "/data",
        z.object({
          operationalLayers: z.array(
            z.object({ title: z.string().optional(), url: z.string().optional() }),
          ),
        }),
        signal,
      );
      const choices: ArcChoice[] = [];
      for (const layer of data.operationalLayers) {
        if (!layer.url) continue;
        const path = servicePath(layer.url);
        if (!path || path.id === null) continue;
        choices.push({
          name: layer.title || "Layer " + path.id,
          url: path.root + "/" + path.id,
          type: path.feature ? "esri-feature" : "esri-dynamic",
        });
      }
      if (!choices.length)
        throw new Error("No direct FeatureServer or MapServer sublayers in this web map.");
      return {
        title,
        choices,
        description:
          "Direct service sublayers only. Web map styling, filters and basemaps are omitted.",
      };
    }
    raw = info.url ?? "";
  }
  const path = servicePath(raw);
  if (!path)
    throw new Error("Use a public HTTPS FeatureServer, MapServer or ArcGIS Online item URL.");
  const { root, feature, id } = path;
  const url = id === null ? root : root + "/" + id;
  const data = await metadata(url, service, signal);
  const choices: ArcChoice[] = [];
  const type = feature ? "esri-feature" : "esri-dynamic";
  if (id !== null && data.name && data.type !== "Table" && data.type !== "Group Layer") {
    choices.push({ url, name: data.name, type });
  } else if (!feature && data.singleFusedMapCache) {
    if (![3857, 102100, 102113].includes(data.tileInfo?.spatialReference.wkid ?? 0))
      throw new Error("Only Web Mercator tile caches are supported.");
    choices.push({
      url: root + "/tile/{z}/{y}/{x}",
      type: "tile",
      name: title || data.mapName || "Cached map",
    });
  } else {
    for (const layer of data.layers ?? []) {
      if (layer.subLayerIds?.length || layer.type === "Group Layer" || layer.type === "Table")
        continue;
      choices.push({ url: root + "/" + layer.id, type, name: layer.name });
    }
  }
  if (!choices.length) throw new Error("No displayable layers found. Try the service root.");
  return {
    title: title || data.mapName || data.name || (feature ? "Feature service" : "Map service"),
    description: data.description?.slice(0, 240) ?? "",
    choices,
  };
}

export async function fields(url: string, signal: AbortSignal) {
  const result = await metadata(
    url,
    z.object({
      fields: z
        .array(
          z.object({
            name: z.string(),
            alias: z.string().optional(),
            type: z.string(),
          }),
        )
        .optional(),
    }),
    signal,
  );
  return (result.fields ?? []).filter(
    (f) =>
      fieldName.safeParse(f.name).success &&
      /^esriFieldType(String|OID|SmallInteger|Integer|Double|Single|BigInteger)$/.test(f.type),
  );
}

export async function legend(root: string, signal: AbortSignal) {
  const result = await metadata(
    root + "/legend",
    z.object({
      layers: z.array(
        z.object({
          layerId: z.number(),
          layerName: z.string(),
          legend: z.array(
            z.object({
              label: z.string(),
              imageData: z
                .string()
                .max(200000)
                .regex(/^[A-Za-z0-9+/=]*$/),
            }),
          ),
        }),
      ),
    }),
    signal,
  );
  return result.layers;
}

export async function searchItems(text: string, signal: AbortSignal) {
  const keywords = text
    .trim()
    .replace(/[^\p{L}\p{N} -]/gu, " ")
    .trim();
  if (!keywords) throw new Error("Enter a place or dataset name.");
  const params = new URLSearchParams({
    q:
      "(" +
      keywords +
      ') AND access:public AND (type:"Feature Service" OR type:"Map Service" OR type:"Web Map")',
    num: "12",
  });
  const schema = z.object({
    results: z.array(
      z.object({
        id: z.string().regex(/^[a-f0-9]{32}$/i),
        title: z.string(),
        owner: z.string(),
        type: z.string(),
      }),
    ),
  });
  const data = await metadata(
    "https://www.arcgis.com/sharing/rest/search?" + params,
    schema,
    signal,
  );
  return data.results;
}
