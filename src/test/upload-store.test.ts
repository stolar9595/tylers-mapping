import { expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { deleteUpload, loadUploads, storeUpload } from "../lib/upload-store";
import type { StoredUpload } from "../lib/map-layers";

const upload: StoredUpload = {
  id: "upl-1",
  name: "Survey",
  color: "#ff0000",
  geojson: { type: "Point", coordinates: [-90, 45] },
};

async function withStorage(run: (legacy: Map<string, string>) => Promise<void>) {
  const legacy = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptors(globalThis);
  Object.defineProperties(globalThis, {
    indexedDB: { configurable: true, value: new IDBFactory() },
    localStorage: {
      configurable: true,
      value: {
        getItem: (key: string) => legacy.get(key) ?? null,
        removeItem: (key: string) => legacy.delete(key),
      },
    },
  });
  try {
    await run(legacy);
  } finally {
    for (const key of ["indexedDB", "localStorage"]) {
      const descriptor = original[key as keyof typeof original];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("migrates existing uploads once and removes only the chosen record", () =>
  withStorage(async (legacy) => {
    legacy.set("gis-viewer-uploads-v1", JSON.stringify([upload]));
    expect((await loadUploads())[0]?.name).toBe("Survey");
    expect(legacy.size).toBe(0);
    await storeUpload({ ...upload, id: "upl-2" });
    expect((await loadUploads()).length).toBe(2);
    await deleteUpload(upload.id);
    expect((await loadUploads())[0]?.id).toBe("upl-2");
    expect((await loadUploads()).length).toBe(1);
  }));

test("failed migration preserves the original data and rolls back partial writes", () =>
  withStorage(async (legacy) => {
    legacy.set("gis-viewer-uploads-v1", JSON.stringify([upload, { name: "Missing id" }]));
    await loadUploads().catch(() => undefined);
    expect(legacy.size).toBe(1);
    legacy.clear();
    expect((await loadUploads()).length).toBe(0);
  }));
