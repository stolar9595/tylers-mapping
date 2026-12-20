import { expect, test } from "bun:test";
import { parseMapState, safeServiceUrl } from "../lib/map-state";
import { DEFAULT_BASEMAP_ID, DEFAULT_MAP_VIEW } from "../lib/geographic-preference";
import { STARTER_LAYERS } from "../lib/map-layers";

const state = {
  basemapId: DEFAULT_BASEMAP_ID,
  view: DEFAULT_MAP_VIEW,
  overlays: STARTER_LAYERS,
  drawings: [],
};

test("saved layers preserve defaults and ignore untrusted attribution", () => {
  const overlays = STARTER_LAYERS.map((item) => ({ ...item, attribution: "custom" }));
  const parsed = parseMapState({ ...state, overlays });
  expect(parsed.overlays.length).toBe(STARTER_LAYERS.length);
  expect(parsed.overlays[0]?.attribution).toBe(undefined);
});

test("invalid shared map content is rejected before rendering", () => {
  for (const change of [
    { view: { ...DEFAULT_MAP_VIEW, lat: 95 } },
    { drawings: [{ id: "1", kind: "line", points: [] }] },
    { overlays: [STARTER_LAYERS[0], STARTER_LAYERS[0]] },
    { overlays: [{ ...STARTER_LAYERS[0], url: "https://example.org/?token=x" }] },
    { overlays: [{ ...STARTER_LAYERS[0], type: "geojson", url: undefined, geojson: {} }] },
  ]) {
    let rejected = false;
    try {
      parseMapState({ ...state, ...change });
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
  }
});

test("service URLs require HTTPS and exclude embedded credentials", () => {
  expect(safeServiceUrl("https://example.org/wms?service=WMS")).toBe(true);
  for (const url of [
    "http://example.org",
    "https://user@example.org",
    "https://example.org/?apiKey=x",
  ]) {
    expect(safeServiceUrl(url)).toBe(false);
  }
});
