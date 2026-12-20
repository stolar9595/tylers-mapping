import { expect, test } from "bun:test";
import { parseDatasetFile } from "../lib/dataset-file";

test("device CSV becomes map points with longitude first", () => {
  const result = parseDatasetFile("places.csv", "name,lat,lng\nHome,49,-97\n");
  expect(result.type).toBe("FeatureCollection");
  if (result.type !== "FeatureCollection") throw new Error("Expected features");
  expect(result.features.length).toBe(1);
  const point = result.features[0]?.geometry;
  if (point?.type !== "Point") throw new Error("Expected a point");
  expect(point.coordinates[0]).toBe(-97);
  expect(point.coordinates[1]).toBe(49);
});

test("device GeoJSON retains map geometry and attributes", () => {
  const result = parseDatasetFile(
    "places.geojson",
    JSON.stringify({
      type: "Feature",
      properties: { name: "Home" },
      geometry: { type: "Point", coordinates: [-97, 49] },
    }),
  );
  if (result.type !== "Feature") throw new Error("Expected feature");
  expect(result.properties?.["name"]).toBe("Home");
});

test("non-map JSON and CSV without coordinates are rejected", () => {
  for (const [name, text] of [
    ["data.json", '{"name":"not a map"}'],
    ["data.csv", "name,value\nHome,1"],
    ["data.csv", "lat,lng\n,\n91,181"],
  ]) {
    if (!name || !text) throw new Error("Missing fixture");
    let rejected = false;
    try {
      parseDatasetFile(name, text);
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
  }
});
