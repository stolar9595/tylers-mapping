import Papa from "papaparse";
import { z } from "zod";
import type { GeoJSON } from "geojson";

const position = z.array(z.number().finite()).min(2);
const line = z.array(position).min(2);
const ring = z.array(position).min(4);
const geometry: z.ZodType = z.lazy(() => z.discriminatedUnion("type", [
  z.object({ type: z.literal("Point"), coordinates: position }),
  z.object({ type: z.literal("MultiPoint"), coordinates: z.array(position).min(1) }),
  z.object({ type: z.literal("LineString"), coordinates: line }),
  z.object({ type: z.literal("MultiLineString"), coordinates: z.array(line).min(1) }),
  z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1) }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(ring).min(1)).min(1) }),
  z.object({ type: z.literal("GeometryCollection"), geometries: z.array(geometry).min(1) }),
]));
const feature = z.object({
  type: z.literal("Feature"),
  geometry,
  properties: z.record(z.string(), z.unknown()).nullable().optional(),
  id: z.union([z.string(), z.number()]).optional(),
});
const dataset = z.union([
  feature,
  z.object({ type: z.literal("FeatureCollection"), features: z.array(feature).min(1) }),
  geometry,
]);

/** Normalize device data to GeoJSON before publishing it to the public catalog. */
export function parseDatasetFile(name: string, text: string): GeoJSON {
  if (/\.csv$/i.test(name)) {
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    if (parsed.errors.length) throw new Error("Could not read that CSV file.");
    const fields = parsed.meta.fields ?? [];
    const lat = fields.find((f) => ["lat", "latitude", "y"].includes(f.trim().toLowerCase()));
    const lng = fields.find((f) => ["lng", "lon", "long", "longitude", "x"].includes(f.trim().toLowerCase()));
    if (!lat || !lng) throw new Error("CSV needs latitude and longitude columns (lat/lng).");
    const features = parsed.data.flatMap((row) => {
      const latitude = Number(row[lat]);
      const longitude = Number(row[lng]);
      if (!row[lat]?.trim() || !row[lng]?.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
      return [{ type: "Feature", geometry: { type: "Point", coordinates: [longitude, latitude] }, properties: row }];
    });
    if (!features.length) throw new Error("No valid coordinates found in that CSV.");
    return dataset.parse({ type: "FeatureCollection", features }) as GeoJSON;
  }
  if (!/\.(geojson|json)$/i.test(name)) throw new Error("Choose a GeoJSON, JSON or CSV dataset.");
  try {
    return dataset.parse(JSON.parse(text)) as GeoJSON;
  } catch {
    throw new Error("Choose a valid GeoJSON file containing map features.");
  }
}