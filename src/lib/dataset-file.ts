import Papa from "papaparse";
import { z } from "zod";
import type { GeoJSON } from "geojson";

const position = z.array(z.number().finite()).min(2);
const line = z.array(position).min(2);
const ring = z.array(position).min(4);
const geometry: z.ZodType = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({ type: z.literal("Point"), coordinates: position }),
    z.object({ type: z.literal("MultiPoint"), coordinates: z.array(position).min(1) }),
    z.object({ type: z.literal("LineString"), coordinates: line }),
    z.object({ type: z.literal("MultiLineString"), coordinates: z.array(line).min(1) }),
    z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1) }),
    z.object({
      type: z.literal("MultiPolygon"),
      coordinates: z.array(z.array(ring).min(1)).min(1),
    }),
    z.object({ type: z.literal("GeometryCollection"), geometries: z.array(geometry).min(1) }),
  ]),
);
const feature = z.object({
  type: z.literal("Feature"),
  geometry,
  properties: z.record(z.string(), z.unknown()).nullable().optional(),
  id: z.union([z.string(), z.number()]).optional(),
});
export const dataset = z.union([
  feature,
  z.object({ type: z.literal("FeatureCollection"), features: z.array(feature).min(1) }),
  geometry,
]);

export const DATASET_FILE_ACCEPT = ".geojson,.json,.csv,.kml,.zip";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 50 * 1024 * 1024;

export function datasetFileName(name: string): string {
  return name.replace(/\.(geojson|json|csv|kml|zip)$/i, "");
}

/** Convert locally; selecting a file never uploads it or follows external KML links. */
export async function readDatasetFile(file: File): Promise<GeoJSON> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Choose a dataset smaller than 10 MB.");
  let result: GeoJSON;
  if (/\.kml$/i.test(file.name)) {
    const text = await file.text();
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
      throw new Error("KML files with document types or entities are not supported.");
    const [{ DOMParser }, { kml }] = await Promise.all([
      import("@xmldom/xmldom"),
      import("@tmcw/togeojson"),
    ]);
    try {
      const doc = new DOMParser({
        onError: () => {
          throw new Error("Invalid XML");
        },
      }).parseFromString(text, "text/xml");
      if (doc.documentElement?.localName !== "kml") throw new Error("Not KML");
      result = dataset.parse(kml(doc, { skipNullGeometry: true })) as GeoJSON;
    } catch {
      throw new Error("Choose a valid KML file containing map features.");
    }
  } else if (/\.zip$/i.test(file.name)) {
    const { unzipSync, zipSync } = await import("fflate");
    let expanded = 0;
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (entry) => {
          expanded += entry.originalSize;
          if (expanded > MAX_EXPANDED_BYTES) throw new Error("Archive exceeds limit");
          return (
            !entry.name.split("/").includes("__MACOSX") && /\.(shp|dbf|prj|cpg)$/i.test(entry.name)
          );
        },
      });
    } catch {
      throw new Error(
        "Could not read that ZIP. Choose a valid shapefile ZIP smaller than 50 MB when unpacked.",
      );
    }
    // Normalize extension case and preserve folder paths so companion files stay together.
    const normalized: Record<string, Uint8Array> = {};
    for (const [name, bytes] of Object.entries(files)) {
      const key = name.toLowerCase();
      if (normalized[key]) throw new Error("The ZIP contains duplicate shapefile names.");
      normalized[key] = bytes;
    }
    const shapes = Object.keys(normalized).filter((name) => name.endsWith(".shp"));
    if (!shapes.length)
      throw new Error("The ZIP must contain a .shp file and its matching .dbf file.");
    for (const name of shapes) {
      if (!normalized[`${name.slice(0, -4)}.dbf`])
        throw new Error(`Missing matching .dbf file for ${name}.`);
    }
    const { default: proj4 } = await import("proj4");
    for (const name of shapes) {
      const projection = normalized[`${name.slice(0, -4)}.prj`];
      if (projection) {
        try {
          proj4(new TextDecoder().decode(projection));
        } catch {
          throw new Error(
            `Unsupported projection in ${name}. Include a valid .prj file or export the shapefile as WGS84.`,
          );
        }
      }
    }
    try {
      const { default: shp } = await import("shpjs");
      const zip = zipSync(normalized, { level: 0 });
      const buffer = new ArrayBuffer(zip.byteLength);
      new Uint8Array(buffer).set(zip);
      const collections = await shp(buffer);
      const all = Array.isArray(collections) ? collections : [collections];
      result = dataset.parse({
        type: "FeatureCollection",
        features: all.flatMap((collection) => collection.features),
      }) as GeoJSON;
      const validCoordinates = (value: unknown): boolean => {
        if (!Array.isArray(value)) return false;
        if (typeof value[0] === "number")
          return (
            Math.abs(value[0]) <= 180 && typeof value[1] === "number" && Math.abs(value[1]) <= 90
          );
        return value.every(validCoordinates);
      };
      if (
        result.type === "FeatureCollection" &&
        result.features.some(
          (f) =>
            f.geometry && "coordinates" in f.geometry && !validCoordinates(f.geometry.coordinates),
        )
      )
        throw new Error("Coordinates outside WGS84");
    } catch {
      throw new Error(
        "Could not convert that shapefile. Include matching .shp, .dbf and, for projected coordinates, .prj files.",
      );
    }
  } else {
    result = parseDatasetFile(file.name, await file.text());
  }
  if (new Blob([JSON.stringify(result)]).size > MAX_FILE_BYTES)
    throw new Error("That dataset is too large after conversion (10 MB maximum).");
  return result;
}

/** Normalize device data to GeoJSON before publishing it to the public catalog. */
export function parseDatasetFile(name: string, text: string): GeoJSON {
  if (/\.csv$/i.test(name)) {
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    if (parsed.errors.length) throw new Error("Could not read that CSV file.");
    const fields = parsed.meta.fields ?? [];
    const lat = fields.find((f) => ["lat", "latitude", "y"].includes(f.trim().toLowerCase()));
    const lng = fields.find((f) =>
      ["lng", "lon", "long", "longitude", "x"].includes(f.trim().toLowerCase()),
    );
    if (!lat || !lng) throw new Error("CSV needs latitude and longitude columns (lat/lng).");
    const features = parsed.data.flatMap((row) => {
      const latitude = Number(row[lat]);
      const longitude = Number(row[lng]);
      if (
        !row[lat]?.trim() ||
        !row[lng]?.trim() ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      )
        return [];
      return [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [longitude, latitude] },
          properties: row,
        },
      ];
    });
    if (!features.length) throw new Error("No valid coordinates found in that CSV.");
    return dataset.parse({ type: "FeatureCollection", features }) as GeoJSON;
  }
  if (!/\.(geojson|json)$/i.test(name))
    throw new Error("Choose a GeoJSON, JSON, CSV, KML or zipped shapefile dataset.");
  try {
    return dataset.parse(JSON.parse(text)) as GeoJSON;
  } catch {
    throw new Error("Choose a valid GeoJSON file containing map features.");
  }
}
