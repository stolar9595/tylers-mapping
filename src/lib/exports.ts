import type { FeatureCollection } from "geojson";

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[\\/:*?"<>|]/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function exportData(data: FeatureCollection, name: string, kml: boolean) {
  if (kml) {
    const { toKML } = await import("@placemarkio/tokml");
    download(
      new Blob([toKML(data)], { type: "application/vnd.google-earth.kml+xml" }),
      name + ".kml",
    );
  } else
    download(new Blob([JSON.stringify(data)], { type: "application/geo+json" }), name + ".geojson");
}

export async function exportImage() {
  const map = document.querySelector<HTMLElement>(".leaflet-container");
  if (!map) throw new Error("Wait for the map to load.");
  const images = Array.from(map.querySelectorAll<HTMLImageElement>("img"));
  if (images.some((img) => !img.complete || !img.naturalWidth))
    throw new Error("Some tiles are loading or unavailable. Retry or use Print.");
  const { toBlob } = await import("html-to-image");
  const blob = await toBlob(map, {
    pixelRatio: 1,
    skipFonts: true,
    includeQueryParams: true,
    filter: (node) =>
      !node.classList?.contains("leaflet-control-zoom") &&
      !node.classList?.contains("leaflet-control-location"),
  });
  if (!blob) throw new Error("Image unavailable. Use Print instead.");
  download(blob, "map.png");
}
