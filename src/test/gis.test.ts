import { test, expect } from "bun:test";
import {
  boundsOf,
  dms,
  drawingData,
  features,
  perimeter,
  project,
  reorder,
  utmZone,
} from "../lib/gis";
import { parseMapState } from "../lib/map-state";
import { STARTER_LAYERS } from "../lib/map-layers";
import { DEFAULT_BASEMAP_ID } from "../lib/geographic-preference";
import { toKML } from "@placemarkio/tokml";

test("UTM central meridian and southern hemisphere round trip", async () => {
  const [e, n] = await project([-123, 0], 10, false);
  expect(e).toBeCloseTo(500000, 3);
  expect(n).toBeCloseTo(0, 3);
  const pair = await project([151.21, -33.86], 56, true);
  const [lng, lat] = await project(pair, 56, true, true);
  expect(lat).toBeCloseTo(-33.86, 6);
  expect(lng).toBeCloseTo(151.21, 6);
});
test("zone boundaries, special zones and DMS rounding", () => {
  expect(utmZone(45, -75)).toBe(18);
  expect(utmZone(0, 180)).toBe(60);
  expect(utmZone(60, 4)).toBe(32);
  expect(utmZone(75, 10)).toBe(33);
  expect(utmZone(85, 5)).toBe(null);
  expect(dms(-74.99999999, false)).toBe("75° 0′ 0.00″ W");
});
test("drawing export closes polygons and writes longitude first", () => {
  const data = drawingData([
    {
      id: "1",
      kind: "area",
      points: [
        [45, -75],
        [46, -75],
        [46, -76],
      ],
    },
    { id: "2", kind: "note", label: "A & B", points: [[44, -79]] },
  ]);
  const g = data.features[0]!.geometry;
  expect(g.type === "Polygon" && g.coordinates[0]?.length).toBe(4);
  expect(JSON.stringify(boundsOf(data.features))).toBe("[[44,-79],[46,-75]]");
  expect(toKML(data).includes("-79,44")).toBe(true);
  expect(
    perimeter([
      [0, 0],
      [0, 1],
      [1, 1],
    ]),
  ).toBeGreaterThan(379000);
});
test("attribute zoom supports large geometries and collections", () => {
  const rows = features({
    type: "GeometryCollection",
    geometries: [
      {
        type: "LineString",
        coordinates: Array.from({ length: 150000 }, (_, i) => [i / 10000, 32]),
      },
    ],
  });
  expect(boundsOf(rows)?.[1][1]).toBe(14.9999);
  expect(boundsOf([])).toBe(null);
});
test("styles, order and bookmarks persist without mutating the source", () => {
  const moved = reorder(STARTER_LAYERS, STARTER_LAYERS[0]!.id, 1);
  expect(moved[1]).toBe(STARTER_LAYERS[0]);
  const state = parseMapState({
    basemapId: DEFAULT_BASEMAP_ID,
    drawings: [],
    view: null,
    overlays: moved.map((o) => ({ ...o, weight: 4, group: "Survey", radius: 8 })),
    bookmarks: [{ name: "Site", lat: 44, lng: -75, zoom: 10 }],
  });
  expect(state.overlays[0]?.weight).toBe(4);
  expect(state.overlays[1]?.group).toBe("Survey");
  expect(state.bookmarks?.[0]?.name).toBe("Site");
});
