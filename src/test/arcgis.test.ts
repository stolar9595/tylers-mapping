import { test, expect } from "bun:test";
import {
  discover,
  filterSchema,
  itemId,
  searchItems,
  servicePath,
  whereClause,
} from "../lib/arcgis";
import { parseMapState } from "../lib/map-state";
import { DEFAULT_BASEMAP_ID } from "../lib/geographic-preference";

const root = "https://example.org/ArcGIS/rest/services/Water/MapServer";
const item = "0123456789abcdef0123456789abcdef";
const signal = new AbortController().signal;
async function fixture(data: unknown[], check: (requests: string[]) => Promise<void>) {
  const saved = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return Response.json(data.shift());
  }) as typeof fetch;
  try {
    await check(requests);
  } finally {
    globalThis.fetch = saved;
  }
}

test("recognizes ArcGIS Online item links and numbered layer zero", () => {
  expect(itemId("https://city.maps.arcgis.com/home/item.html?id=" + item)).toBe(item);
  expect(itemId("https://example.org/?id=" + item)).toBe(null);
  expect(servicePath(root + "/0/?f=pjson")?.id).toBe(0);
  expect(servicePath(root + "/0?token=private")).toBe(null);
  expect(servicePath(root + "/1/query")).toBe(null);
});

test("Online search resolves item services and omits groups and tables", async () => {
  await fixture(
    [
      { results: [{ id: item, title: "Water", owner: "City", type: "Map Service" }] },
      { title: "Water", type: "Map Service", url: root },
      {
        layers: [
          { name: "Water", id: 4, subLayerIds: [0, 7] },
          { name: "Lake", id: 0 },
          { name: "River", id: 7 },
          { name: "Measurements", type: "Table", id: 9 },
        ],
      },
    ],
    async (requests) => {
      const results = await searchItems("Lac Québec", signal);
      expect(new URL(requests[0]!).searchParams.get("q")?.includes("access:public")).toBe(true);
      const result = await discover(results[0]!.id, signal);
      expect(result.choices.length).toBe(2);
      expect(result.choices[0]?.url).toBe(root + "/0");
      expect(result.choices[1]?.type).toBe("esri-dynamic");
    },
  );
});

test("web map imports only direct public service references", async () => {
  await fixture(
    [
      { title: "Test", type: "Web Map" },
      {
        operationalLayers: [
          { url: root + "/0" },
          { url: root + "/2?token=private" },
          { title: "Inline" },
        ],
      },
    ],
    async () => {
      expect((await discover(item, signal)).choices.length).toBe(1);
    },
  );
});

test("Web Mercator caches use ArcGIS tile order", async () => {
  await fixture(
    [{ singleFusedMapCache: true, tileInfo: { spatialReference: { wkid: 102100 } } }],
    async () => {
      expect((await discover(root, signal)).choices[0]?.url).toBe(root + "/tile/{z}/{y}/{x}");
    },
  );
});

test("private services return a useful message even on HTTP 200", async () => {
  await fixture([{ error: { code: 499 } }], async () => {
    const result = await discover(root, signal).catch((e: Error) => e.message);
    expect(String(result).includes("Access denied")).toBe(true);
  });
});

test("filter values are typed, escaped and preserved in saved maps", () => {
  const filter = filterSchema.parse({ field: "NAME", op: "=", value: "O'Brien" });
  expect(whereClause(filter)).toBe("NAME = 'O''Brien'");
  expect(whereClause({ field: "SIZE", op: ">", value: 45 })).toBe("SIZE > 45");
  expect(filterSchema.safeParse({ ...filter, field: "two fields" }).success).toBe(false);
  expect(filterSchema.safeParse({ ...filter, op: "OR" }).success).toBe(false);
  const state = parseMapState({
    basemapId: DEFAULT_BASEMAP_ID,
    drawings: [],
    view: null,
    overlays: [
      {
        id: "water",
        name: "Water",
        url: root + "/0",
        type: "esri-dynamic",
        opacity: 1,
        color: "#ffffff",
        visible: true,
        arcFilter: filter,
      },
    ],
  });
  expect(state.overlays[0]?.arcFilter?.value).toBe("O'Brien");
});
