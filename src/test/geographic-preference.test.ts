import { expect, test } from "bun:test";
import {
  canadaFirstDatasets,
  DEFAULT_BASEMAP_ID,
  DEFAULT_MAP_VIEW,
  placeSearchUrl,
} from "../lib/geographic-preference";
import { BASEMAPS, STARTER_LAYERS } from "../lib/map-layers";

test("new maps start in Canada with continuous streets and Canadian topography available", () => {
  expect(DEFAULT_MAP_VIEW.lat).toBe(58);
  expect(DEFAULT_MAP_VIEW.lng).toBe(-98);
  expect(DEFAULT_MAP_VIEW.zoom).toBe(3);
  expect(DEFAULT_BASEMAP_ID).toBe("osm");
  expect(BASEMAPS.find((b) => b.id === "canada-toporama")?.wmsLayers).toBe("WMS-Toporama");
});

test("starter data favours Canada rather than US-only radar", () => {
  expect(STARTER_LAYERS[0]?.id).toBe("canada-boundaries");
  expect(STARTER_LAYERS.find((l) => l.visible)?.wmsLayers).toBe("RADAR_1KM_RRAI");
  expect(STARTER_LAYERS.some((l) => l.id === "noaa-radar")).toBe(false);
});

test("place search prefers Canada without restricting worldwide results", () => {
  const canadian = new URL(placeSearchUrl("Victoria", "canada"));
  expect(canadian.searchParams.get("viewbox")).toBe("-141,83,-52,41");
  expect(canadian.searchParams.get("bounded")).toBe("0");
  expect(canadian.searchParams.has("countrycodes")).toBe(false);
  expect(new URL(placeSearchUrl("Paris", "world")).searchParams.has("viewbox")).toBe(false);
});

test("Canadian catalog entries come first without discarding other datasets", () => {
  const worldwide = {
    name: "USA States",
    provider: "Esri",
    category: "Boundaries",
    url: "https://example.com/states",
  };
  const canada = {
    name: "Canada Lakes & Rivers",
    provider: "NRCan",
    category: "Water",
    url: "https://maps.geogratis.gc.ca/wms/toporama_en",
  };
  const original = [worldwide, canada];
  const sorted = canadaFirstDatasets(original);
  expect(sorted[0]).toBe(canada);
  expect(sorted[1]).toBe(worldwide);
  expect(original[0]).toBe(worldwide);
});

test("background maps cover Canada and the world with unique, secure sources", () => {
  const ids = new Set(BASEMAPS.map((b) => b.id));
  expect(ids.size).toBe(BASEMAPS.length);
  expect(BASEMAPS.length).toBeGreaterThan(15);
  expect(BASEMAPS.filter((b) => !b.url.startsWith("https://")).length).toBe(0);
  expect(new Set(STARTER_LAYERS.map((l) => l.id)).size).toBe(STARTER_LAYERS.length);
});
