import { describe, expect, test } from "bun:test";

import { formatArea, formatDistance, haversine, latToY, lngToX, pathLength, polygonArea, tileBounds, xToLng, yToLat } from "./geo";
import { tileUrl } from "./sources";
import { featureContains, featureQueryUrl, type Feature } from "./vector";

describe("measurements", () => {
  test("one degree of longitude on the equator is about 111.2 km", () => {
    expect(haversine([0, 0], [0, 1]) / 1000).toBeCloseTo(111.195, 2);
  });
  test("a line's length is the sum of its legs", () => {
    expect(pathLength([[0, 0], [0, 1], [0, 2]])).toBeCloseTo(2 * haversine([0, 0], [0, 1]), 3);
  });
  test("a one-degree square on the equator is about 12,364 km²", () => {
    expect(polygonArea([[0, 0], [0, 1], [1, 1], [1, 0]]) / 1e6).toBeCloseTo(12364, -1);
  });
  test("distances and areas read in the units people use", () => {
    expect(formatDistance(850)).toBe("850 m");
    expect(formatDistance(1240)).toBe("1.24 km");
    expect(formatArea(25000)).toBe("2.50 ha");
    expect(formatArea(3.2e6)).toBe("3.20 km²");
  });
});

describe("map projection", () => {
  test("positions survive a round trip", () => {
    expect(xToLng(lngToX(-116.23))).toBeCloseTo(-116.23, 6);
    expect(yToLat(latToY(51.41))).toBeCloseTo(51.41, 6);
  });
  test("the single zoom-0 tile covers the whole world", () => {
    const [minX, minY, maxX, maxY] = tileBounds(0, 0, 0);
    expect(minX).toBeCloseTo(-20037508.34, 1);
    expect(maxY).toBeCloseTo(20037508.34, 1);
    expect(maxX).toBeCloseTo(-minX, 1);
    expect(minY).toBeCloseTo(-maxY, 1);
  });
});

describe("layer addresses", () => {
  test("tile layers fill in zoom, column and row", () => {
    expect(tileUrl({ type: "tile", url: "https://t/{z}/{x}/{y}.png" }, 3, 5, 4)).toBe("https://t/4/3/5.png");
  });
  test("WMS layers ask for the tile's box and keep a requested version", () => {
    const url = tileUrl({ type: "wms", url: "https://w/ows?version=1.3.0", wmsLayers: "dtm" }, 0, 0, 0);
    expect(url).toContain("version=1.3.0");
    expect(url).toContain("crs=EPSG%3A3857");
    expect(url).toContain("layers=dtm");
  });
  test("an ArcGIS sublayer address shows only that sublayer", () => {
    const url = tileUrl({ type: "esri-dynamic", url: "https://a/MapServer/4" }, 0, 0, 0);
    expect(url).toContain("https://a/MapServer/export?");
    expect(url).toContain("layers=show%3A4");
  });
  test("feature layers are asked only for what is in view", () => {
    expect(featureQueryUrl("https://a/FeatureServer/0/", [-120, 49, -110, 60], 5)).toContain(
      "FeatureServer/0/query?where=1%3D1",
    );
  });
});

test("a tap inside an outline finds it, a tap in its hole does not", () => {
  const f: Feature = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [
        [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
        [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
      ],
    },
  };
  expect(featureContains(f, 2, 2)).toBe(true);
  expect(featureContains(f, 5, 5)).toBe(false);
  expect(featureContains(f, 12, 2)).toBe(false);
});
