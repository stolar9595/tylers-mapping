import { expect, test } from "bun:test";
import {
  drawingLabel,
  formatArea,
  formatDistance,
  haversine,
  pathLength,
  polygonArea,
} from "../lib/measure";

test("one degree of longitude at the equator is ~111.2 km", () => {
  expect(haversine([0, 0], [0, 1]) / 1000).toBeCloseTo(111.2, 0);
});

test("path length sums segments", () => {
  expect(
    pathLength([
      [0, 0],
      [0, 1],
      [0, 2],
    ]),
  ).toBeCloseTo(2 * haversine([0, 0], [0, 1]), 3);
});

test("1°x1° square at the equator is ~12,364 km²", () => {
  const a =
    polygonArea([
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) / 1e6;
  expect(a).toBeGreaterThan(12300);
  expect(a).toBeLessThan(12400);
});

test("area needs at least three points", () => {
  expect(
    polygonArea([
      [0, 0],
      [1, 1],
    ]),
  ).toBe(0);
});

test("formatting switches units", () => {
  expect(formatDistance(850)).toBe("850 m");
  expect(formatDistance(1500)).toBe("1.50 km");
  expect(formatArea(20000)).toBe("2.00 ha");
});

test("date line polygons use the short arc in either direction", () => {
  const expected = polygonArea([
    [0, 179],
    [0, 181],
    [1, 181],
    [1, 179],
  ]);
  expect(
    polygonArea([
      [0, 179],
      [0, -179],
      [1, -179],
      [1, 179],
    ]),
  ).toBeCloseTo(expected, 2);
  expect(
    polygonArea([
      [1, 179],
      [1, -179],
      [0, -179],
      [0, 179],
    ]),
  ).toBeCloseTo(expected, 2);
});

test("a titled line is labelled with its title and its length", () => {
  const points: [number, number][] = [
    [0, 0],
    [0, 0.1],
  ];
  expect(drawingLabel({ id: "a", kind: "line", points })).toBe("11.12 km");
  expect(drawingLabel({ id: "a", kind: "line", points, label: "Creek" })).toBe("Creek · 11.12 km");
  expect(drawingLabel({ id: "b", kind: "note", points: [[0, 0]], label: "Camp" })).toBe("Camp");
});
