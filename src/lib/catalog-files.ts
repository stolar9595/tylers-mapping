import { supabase } from "@/integrations/supabase/client";

export function catalogFilePath(url: string): string | null {
  const base = `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/authenticated/catalog-data/`;
  return url.startsWith(base) ? url.slice(base.length) : null;
}

export async function uploadCatalogFile(json: string): Promise<string> {
  const path = `${crypto.randomUUID()}.geojson`;
  const { error } = await supabase.storage
    .from("catalog-data")
    .upload(path, new Blob([json], { type: "application/geo+json" }), { cacheControl: "0" });
  if (error) throw new Error(error.message);
  return `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/authenticated/catalog-data/${path}`;
}

export async function removeCatalogFile(url: string) {
  const path = catalogFilePath(url);
  if (!path || !/^[a-f0-9-]{36}\.geojson$/i.test(path)) return;
  // Another entry may still reference this file, including after a lost write response.
  const { data, error } = await supabase
    .from("catalog_datasets")
    .select("id")
    .like("url", "%/storage/v1/object/authenticated/catalog-data/" + path)
    .limit(1);
  if (error || !data) throw new Error("Could not verify file references.");
  if (data.length) return;
  const result = await supabase.storage.from("catalog-data").remove([path]);
  if (result.error) throw new Error("Could not remove the old catalog file.");
}

export async function fetchMapGeoJSON(url: string, signal?: AbortSignal): Promise<GeoJSON.GeoJSON> {
  const path = catalogFilePath(url);
  if (path) {
    const { data, error } = await supabase.storage.from("catalog-data").download(path);
    if (error) throw new Error(error.message);
    return JSON.parse(await data.text()) as GeoJSON.GeoJSON;
  }
  const response = await fetch(url, { signal: signal ?? null });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<GeoJSON.GeoJSON>;
}
