import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as esri from "esri-leaflet";
import "leaflet/dist/leaflet.css";

import { BASEMAPS, type OverlayLayer } from "@/lib/map-layers";
import {
  drawingSummary,
  formatArea,
  formatDistance,
  pathLength,
  polygonArea,
  type Drawing,
  type LatLng,
} from "@/lib/measure";

export type DrawMode = "line" | "area" | "note" | null;
export interface MapView {
  lat: number;
  lng: number;
  zoom: number;
}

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
  drawMode?: DrawMode;
  drawings?: Drawing[];
  onDrawingAdd?: (d: Drawing) => void;
  onDrawEnd?: () => void;
  onViewChange?: (v: MapView) => void;
  /** Jump (no animation, no marker) when this changes. */
  view?: MapView | null;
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

export default function LeafletMap({
  basemapId,
  overlays,
  flyTo,
  drawMode = null,
  drawings = [],
  onDrawingAdd,
  onDrawEnd,
  onViewChange,
  view,
}: Props) {
  const drawingsGroupRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.Layer | null>(null);
  const [draft, setDraft] = useState<LatLng[]>([]);
  const cbRef = useRef({ onDrawingAdd, onDrawEnd, onViewChange, drawMode });
  cbRef.current = { onDrawingAdd, onDrawEnd, onViewChange, drawMode };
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
    map.on("moveend", () => {
      const c = map.getCenter();
      cbRef.current.onViewChange?.({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      const mode = cbRef.current.drawMode;
      if (!mode) return;
      const pt: LatLng = [e.latlng.lat, e.latlng.lng];
      if (mode === "note") {
        const label = window.prompt("Annotation text")?.trim();
        if (label) cbRef.current.onDrawingAdd?.({ id: `drw-${Date.now()}`, kind: "note", points: [pt], label });
        cbRef.current.onDrawEnd?.();
        return;
      }
      setDraft((prev) => [...prev, pt]);
    });
    drawingsGroupRef.current = L.layerGroup().addTo(map);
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

  // Drawing mode: crosshair cursor, no double-click zoom, reset draft
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setDraft([]);
    map.getContainer().style.cursor = drawMode ? "crosshair" : "";
    if (drawMode) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
  }, [drawMode]);

  // Draft preview
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (draftLayerRef.current) map.removeLayer(draftLayerRef.current);
    draftLayerRef.current = null;
    if (draft.length === 0) return;
    const style = { color: "#facc15", weight: 2.5, dashArray: "6 4", fillOpacity: 0.15 };
    const layer =
      drawMode === "area" && draft.length >= 3 ? L.polygon(draft, style) : L.polyline(draft, style);
    draftLayerRef.current = layer.addTo(map);
  }, [draft, drawMode]);

  // Saved drawings
  useEffect(() => {
    const group = drawingsGroupRef.current;
    if (!group) return;
    group.clearLayers();
    for (const d of drawings) {
      const style = { color: "#facc15", weight: 2.5, fillOpacity: 0.2 };
      const layer =
        d.kind === "note"
          ? L.circleMarker(d.points[0]!, { radius: 6, color: "#facc15", fillColor: "#facc15", fillOpacity: 0.9 })
          : d.kind === "area"
            ? L.polygon(d.points, style)
            : L.polyline(d.points, style);
      layer.bindTooltip(escapeHtml(drawingSummary(d)), { permanent: true, direction: "top", className: "font-semibold" });
      group.addLayer(layer);
    }
  }, [drawings]);

  // Jump to a saved view
  useEffect(() => {
    if (view && mapRef.current) mapRef.current.setView([view.lat, view.lng], view.zoom);
  }, [view]);

  function finishDraft() {
    const min = drawMode === "area" ? 3 : 2;
    if (drawMode && drawMode !== "note" && draft.length >= min) {
      onDrawingAdd?.({ id: `drw-${Date.now()}`, kind: drawMode, points: draft });
    }
    setDraft([]);
    onDrawEnd?.();
  }

  const liveMeasure =
    drawMode === "area" ? formatArea(polygonArea(draft)) : formatDistance(pathLength(draft));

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
      {drawMode && (
        <div className="absolute bottom-24 left-1/2 z-[1200] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
          <span className="text-muted-foreground">
            {drawMode === "note"
              ? "Tap the map to place a note"
              : draft.length === 0
                ? `Tap the map to start ${drawMode === "area" ? "an area" : "a line"}`
                : liveMeasure}
          </span>
          {drawMode !== "note" && (
            <button
              type="button"
              onClick={finishDraft}
              className="rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground"
            >
              Finish
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft([]);
              onDrawEnd?.();
            }}
            className="rounded-md border border-border px-2 py-1"
          >
            Cancel
          </button>
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded-md border border-border bg-card/90 px-2.5 py-1 font-mono text-[11px] text-muted-foreground backdrop-blur">
        {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)} · z{coords.zoom}
      </div>
    </div>
  );
}
