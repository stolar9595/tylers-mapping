import type { GeoJSON } from "geojson";

export function importDeviceFile(file: File, serialize: true): Promise<string>;
export function importDeviceFile(file: File): Promise<GeoJSON>;
export async function importDeviceFile(file: File, serialize = false): Promise<string | GeoJSON> {
  if (typeof Worker === "undefined") {
    const { readDatasetFile } = await import("./dataset-file");
    const data = await readDatasetFile(file);
    return serialize ? JSON.stringify(data) : data;
  }
  const worker = new Worker(new URL("./dataset.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<string | GeoJSON>((resolve, reject) => {
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.value);
      worker.onerror = worker.onmessageerror = () =>
        reject(new Error("Dataset conversion failed. Try a smaller file."));
      worker.postMessage({ file, serialize });
    });
  } finally {
    worker.terminate();
  }
}
