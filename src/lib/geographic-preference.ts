/** Browser/SSR-safe geographic defaults; saved map state is never rewritten. */
export const DEFAULT_MAP_VIEW = { lat: 58, lng: -98, zoom: 3 };
export const DEFAULT_BASEMAP_ID = "osm";
export type SearchArea = "canada" | "world";

export function placeSearchUrl(query: string, area: SearchArea): string {
  const params = new URLSearchParams({ format: "json", limit: "6", q: query });
  if (area === "canada") {
    // Nominatim prefers this viewbox, but still returns places outside it.
    params.set("viewbox", "-141,83,-52,41");
    params.set("bounded", "0");
  }
  return `https://nominatim.openstreetmap.org/search?${params}`;
}

interface GeographicDataset {
  name: string;
  provider: string;
  url: string;
  category: string;
}
export function isCanadianDataset(dataset: GeographicDataset): boolean {
  if (
    /\b(canada|canadian|statistics canada|natural resources canada)\b/i.test(
      `${dataset.name} ${dataset.provider}`,
    )
  )
    return true;
  try {
    const host = new URL(dataset.url).hostname;
    return host.endsWith(".gc.ca") || host.endsWith(".statcan.gc.ca");
  } catch {
    return false;
  }
}

export function canadaFirstDatasets<T extends GeographicDataset>(datasets: T[]): T[] {
  return [...datasets].sort(
    (a, b) =>
      Number(isCanadianDataset(b)) - Number(isCanadianDataset(a)) ||
      a.category.localeCompare(b.category) ||
      a.name.localeCompare(b.name),
  );
}
