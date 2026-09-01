import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as esri from "esri-leaflet";
import "leaflet/dist/leaflet.css";

import { BASEMAPS, type OverlayLayer } from "@/lib/map-layers";

export interface FlyToTarget {
  lat: number;
  lng: number;
  zoom: number;
  label: string;
}

interface Props {
  basemapId: string;
  overlays: OverlayLayer[];
  flyTo: FlyToTarget | null;
}

function escapeHtml(s: unknown): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function propsPopup(properties: Record<string, unknown> | null | undefined): string {
  if (!properties) return "<em>No attributes</em>";
  const rows = Object.entries(properties)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 24)
    .map(
      ([k, v]) =>
        `<tr><td style="font-weight:600;padding:1px 8px 1px 0;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`,
    )
    .join("");
  return `<div style="max-height:220px;overflow:auto;font-size:12px"><table>${rows}</table></div>`;
}

function buildOverlay(def: OverlayLayer): L.Layer | null {
  switch (def.type) {
    case "esri-feature": {
      if (!def.url) return null;
      const layer = esri.featureLayer({
        url: def.url,
        opacity: def.opacity,
        style: () => ({
          color: def.color,
          weight: 1.5,
          fillColor: def.color,
          fillOpacity: 0.25 * def.opacity,
        }),
        pointToLayer: (_f, latlng) =>
          L.circleMarker(latlng, {
            radius: 5,
            color: def.color,
            weight: 1.5,
            fillColor: def.color,
            fillOpacity: 0.7,
          }),
      });
      layer.bindPopup((l) => {
        const props = (l as unknown as { feature?: { properties?: Record<string, unknown> } })
          .feature?.properties;
        return propsPopup(props);
      });
      return layer;
    }
    case "esri-dynamic": {
      if (!def.url) return null;
      return esri.dynamicMapLayer({ url: def.url, opacity: def.opacity, f: "image" });
    }
    case "tile": {
      if (!def.url) return null;
      return L.tileLayer(def.url, {
        opacity: def.opacity,
        maxZoom: def.maxZoom ?? 19,
        ...(def.attribution ? { attribution: def.attribution } : {}),
      });
    }
    case "wms": {
      if (!def.url || !def.wmsLayers) return null;
      return L.tileLayer.wms(def.url, {
        layers: def.wmsLayers,
        format: "image/png",
        transparent: true,
        opacity: def.opacity,
      });
    }

    case "geojson": {
      if (!def.geojson && !def.url) return null;
      const layer = L.geoJSON(def.geojson ?? undefined, {
        style: () => ({
          opacity: def.opacity,
          color: def.color,
          weight: 2,
          fillColor: def.color,
          fillOpacity: 0.25 * def.opacity,
        }),
        pointToLayer: (_f, latlng) =>
          L.circleMarker(latlng, {
            radius: 5,
            color: def.color,
            weight: 1.5,
            fillColor: def.color,
            fillOpacity: 0.75 * def.opacity,
          }),
        onEachFeature: (feature, layer) => {
          const props = (feature as GeoJSON.Feature).properties;
          layer.bindPopup(propsPopup(props as Record<string, unknown> | null));
        },
      });
      // URL-based GeoJSON (live feeds, hosted files): fetch, then populate.
      if (!def.geojson && def.url) {
        fetch(def.url)
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
          .then((data: GeoJSON.GeoJSON) => {
            // Add feature-by-feature so one malformed geometry can't break the layer.
            if (data.type === "FeatureCollection") {
              for (const f of data.features) {
                try {
                  layer.addData(f);
                } catch {
                  /* skip malformed feature */
                }
              }
            } else {
              layer.addData(data);
            }
          })
          .catch((err) => console.error(`Failed to load GeoJSON layer ${def.name}:`, err));
      }
      return layer;
    }
  }
}

/** Stable signature so we only rebuild layers when the definition actually changes. */
function overlaySignature(o: OverlayLayer): string {
  return [
    o.id,
    o.type,
    o.url ?? "",
    o.wmsLayers ?? "",
    o.visible,
    o.opacity,
    o.color,
    o.geojson ? `g:${JSON.stringify(o.geojson).length}` : "",
  ].join("|");
}

export default function LeafletMap({ basemapId, overlays, flyTo }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapRef = useRef<L.TileLayer | null>(null);
  const overlayRefs = useRef<Map<string, { sig: string; layer: L.Layer }>>(new Map());
  const markerRef = useRef<L.Marker | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; zoom: number }>({
    lat: 20,
    lng: 0,
    zoom: 3,
  });

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [20, 0],
      zoom: 3,
      zoomControl: false,
      worldCopyJump: true,
    });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.scale({ position: "bottomright", imperial: false }).addTo(map);
    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      setCoords({ lat: e.latlng.lat, lng: e.latlng.lng, zoom: map.getZoom() });
    });
    map.on("zoomend", () => {
      const c = map.getCenter();
      setCoords({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Basemap sync
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const def = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0]!;
    if (basemapRef.current) map.removeLayer(basemapRef.current);
    basemapRef.current = L.tileLayer(def.url, {
      attribution: def.attribution,
      maxZoom: def.maxZoom,
    }).addTo(map);
  }, [basemapId]);

  // Overlays sync
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const def of overlays) {
      seen.add(def.id);
      const sig = overlaySignature(def);
      const existing = overlayRefs.current.get(def.id);
      if (existing && existing.sig === sig) continue;
      if (existing) {
        map.removeLayer(existing.layer);
        overlayRefs.current.delete(def.id);
      }
      if (!def.visible) continue;
      const layer = buildOverlay(def);
      if (!layer) continue;
      layer.addTo(map);
      overlayRefs.current.set(def.id, { sig, layer });
    }
    for (const [id, entry] of overlayRefs.current) {
      if (!seen.has(id)) {
        map.removeLayer(entry.layer);
        overlayRefs.current.delete(id);
      }
    }
  }, [overlays]);

  // Fly-to + marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom, { duration: 1.2 });
    if (markerRef.current) map.removeLayer(markerRef.current);
    markerRef.current = L.marker([flyTo.lat, flyTo.lng])
      .addTo(map)
      .bindPopup(escapeHtml(flyTo.label))
      .openPopup();
  }, [flyTo]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded-md border border-border bg-card/90 px-2.5 py-1 font-mono text-[11px] text-muted-foreground backdrop-blur">
        {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)} · z{coords.zoom}
      </div>
    </div>
  );
}
