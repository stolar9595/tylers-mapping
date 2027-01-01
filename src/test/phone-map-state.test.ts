import { expect, test } from "bun:test";

import { toPhoneState, toWebState } from "@/lib/api-schemas/map";
import { parseMapState } from "@/lib/map-state";

const stored = {
  basemapId: "osm",
  view: { lat: 51, lng: -115, zoom: 9 },
  bookmarks: [{ name: "Camp", lat: 51, lng: -115, zoom: 12 }],
  drawings: [{ id: "d1", kind: "note", points: [[51, -115]], label: "Trailhead", note: "Gate code", color: "#22c55e" }],
  overlays: [
    { id: "roads", name: "Roads", type: "tile", url: "https://example.com/{z}/{x}/{y}.png", visible: true, opacity: 1, color: "#ff0000", weight: 4, group: "Transport" },
    { id: "upload", name: "My file", type: "geojson", visible: true, opacity: 1, color: "#00ff00", geojson: { type: "Point", coordinates: [-115, 51] } },
  ],
};

test("the phone sees linked layers, drawings with notes, and bookmarks from a website map", () => {
  const phone = toPhoneState(stored);
  expect(phone.layers.map((l) => l.id).join()).toBe("roads");
  expect(phone.layers[0]?.category).toBe("Transport");
  expect(phone.drawings[0]?.note).toBe("Gate code");
  expect(phone.bookmarks[0]?.name).toBe("Camp");
});

test("a save from the phone keeps website-only layers and layer settings", () => {
  const phone = toPhoneState(stored);
  phone.layers[0]!.visible = false;
  phone.drawings.push({ id: "d2", kind: "line", points: [[51, -115], [51.1, -115.1]], label: "Route" });
  const web = parseMapState(toWebState(phone, stored));
  expect(web.overlays.map((o) => o.id).join()).toBe("roads,upload");
  expect(web.overlays[0]?.visible).toBe(false);
  expect(web.overlays[0]?.weight).toBe(4);
  expect(!!web.overlays[1]?.geojson).toBe(true);
  expect(web.drawings.length).toBe(2);
  expect(web.bookmarks?.[0]?.name).toBe("Camp");
});

test("a layer removed on the phone is removed from the saved map", () => {
  const phone = toPhoneState(stored);
  phone.layers = [];
  const web = parseMapState(toWebState(phone, stored));
  expect(web.overlays.map((o) => o.id).join()).toBe("upload");
});
