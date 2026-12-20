import { test, expect } from "bun:test";
import { inside, sampleLine, imagery } from "../lib/field";
import { fetchHeights } from "../lib/elevation.server";
import type { LatLng } from "../lib/measure";

test("elevation samples are evenly spaced by distance with repeated vertices", () => {
  const samples = sampleLine(
    [
      [0, 0],
      [0, 0],
      [0, 0.01],
      [0, 0.2],
      [0, 0.2],
    ],
    3,
  );
  expect(samples[1]?.[1]).toBeCloseTo(0.1, 6);
  expect(samples[2]?.[1]).toBeCloseTo(0.2, 6);
  expect(
    sampleLine([
      [45, -75],
      [45, -75.1],
    ]).length,
  ).toBe(32);
});
test("overlong and empty tracks do not request elevation", () => {
  for (const points of [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0],
      [0, 0],
    ],
    [],
  ] as LatLng[][]) {
    let rejected = false;
    try {
      sampleLine(points);
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
  }
});
test("elevation request uses longitude first, avoids URL credentials and validates responses", async () => {
  const saved = globalThis.fetch;
  const points: LatLng[] = [
    [45, -75],
    [45.1, -75],
  ];
  let sent = "";
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent = String(url);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body)).coordinates[0][0]).toBe(-75);
    expect(init?.cache).toBe("no-store");
    return Response.json({ result: { points: [{ z: 101 }, { z: 120 }] } });
  }) as typeof fetch;
  try {
    expect((await fetchHeights(points, "test-only"))[1]).toBe(120);
    expect(sent.includes("test-only")).toBe(false);
    globalThis.fetch = (async () =>
      Response.json({ result: { points: [{ z: 101 }] } })) as typeof fetch;
    expect(
      await fetchHeights(points, "test-only").then(
        () => false,
        () => true,
      ),
    ).toBe(true);
  } finally {
    globalThis.fetch = saved;
  }
});
test("point-in-area includes edges and excludes the outside of a concave polygon", () => {
  const ring: LatLng[] = [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 2],
    [2, 0],
  ];
  expect(inside([1, 0.5], ring)).toBe(true);
  expect(inside([1, 1.5], ring)).toBe(false);
  expect(inside([0, 1], ring)).toBe(true);
});
test("NASA imagery uses a dated Web Mercator tile template", () => {
  expect(
    imagery("2020-06-10").url?.endsWith("/2020-06-10/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg"),
  ).toBe(true);
});
