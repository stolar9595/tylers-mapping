import { z } from "zod";
import type { LatLng } from "./measure";

const endpoint =
  "https://elevation-api.arcgis.com/arcgis/rest/services/elevation-service/v1/elevation/at-many-points";
export async function fetchHeights(points: LatLng[], key: string) {
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      f: "json",
      relativeTo: "meanSeaLevel",
      coordinates: points.map(([lat, lng]) => [lng, lat]),
    }),
  }).catch(() => {
    throw new Error("Elevation service unavailable.");
  });
  const body: unknown = await response.json().catch(() => null);
  const data = z
    .object({
      result: z.object({
        points: z.array(z.object({ z: z.number().finite() })).length(points.length),
      }),
    })
    .safeParse(body);
  if (!response.ok || !data.success)
    throw new Error(
      "ArcGIS did not return a complete profile. Check coverage and the key’s Elevation privilege.",
    );
  return data.data.result.points.map((p) => p.z);
}
