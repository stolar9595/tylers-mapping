import { expect, test } from "bun:test";
import { activeCollectionFilter } from "../lib/map-collections";

const none = "\u0000none";

test("removing the last map from the selected collection returns to all maps", () => {
  expect(activeCollectionFilter("Fieldwork", [], none)).toBe("");
  expect(activeCollectionFilter("Fieldwork", ["Other maps"], none)).toBe("");
});

test("existing collections and the no-collection filter stay selected", () => {
  expect(activeCollectionFilter("Fieldwork", ["Fieldwork"], none)).toBe("Fieldwork");
  expect(activeCollectionFilter(none, ["Fieldwork"], none)).toBe(none);
  expect(activeCollectionFilter("", ["Fieldwork"], none)).toBe("");
});