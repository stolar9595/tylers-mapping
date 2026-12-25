import { servicePath, whereClause } from "@/lib/arcgis";
import { useMapPrompt } from "./useMapPrompt";
import { clusterPoints } from "./point-clusters";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LocateFixed, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import L from "leaflet";
import * as esri from "esri-leaflet";
import "leaflet/dist/leaflet.css";

import { BASEMAPS, type OverlayLayer } from "@/lib/map-layers";
import { fetchMapGeoJSON } from "@/lib/catalog-files";
import { DEFAULT_MAP_VIEW } from "@/lib/geographic-preference";
import {
  DRAWING_COLOR,
  drawingLabel,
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
  track: LatLng[];
  basemapId: string;
  overlays: OverlayLayer[];
  fitLayer: string | null;
  bounds: import("@/lib/gis").Bounds | null;
  flyTo: FlyToTarget | null;
  drawMode?: DrawMode;
  editing: Drawing | null;
  /** A drawing was tapped: open its title, note and colour. */
  onSelect?: (drawing: Drawing) => void;
  /** Tapping a drawing shows its details instead of opening the editor. */
  readOnly?: boolean;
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

function setLayerOpacity(layer: L.Layer, opacity: number, fill = 0.25) {
  if ("setOpacity" in layer && typeof layer.setOpacity === "function") {
    layer.setOpacity(opacity);
  } else if ("setStyle" in layer && typeof layer.setStyle === "function") {
    layer.setStyle((feature?: GeoJSON.Feature) => ({
      opacity,
      fillOpacity: opacity * (feature?.geometry?.type.endsWith("Point") ? 0.75 : fill),
    }));
  }
}

function sameSource(a: OverlayLayer, b: OverlayLayer) {
  return (
    a.type === b.type &&
    a.url === b.url &&
    a.geojson === b.geojson &&
    a.weight === b.weight &&
    a.radius === b.radius &&
    a.fillOpacity === b.fillOpacity &&
    a.color === b.color &&
    a.wmsLayers === b.wmsLayers &&
    a.maxZoom === b.maxZoom &&
    a.attribution === b.attribution &&
    a.arcFilter === b.arcFilter
  );
}

function buildOverlay(
  map: L.Map,
  pane: string,
  def: OverlayLayer,
  failed: () => void,
  signal: AbortSignal,
): L.Layer | null {
  switch (def.type) {
    case "esri-feature": {
      if (!def.url) return null;
      const layer = esri.featureLayer({
        pane,
        where: def.arcFilter ? whereClause(def.arcFilter) : "1=1",
        attribution: escapeHtml(new URL(def.url).hostname),
        url: def.url,
        opacity: def.opacity,
        style: () => ({
          opacity: def.opacity,
          color: def.color,
          weight: def.weight ?? 1.5,
          fillColor: def.color,
          fillOpacity: (def.fillOpacity ?? 0.25) * def.opacity,
        }),
        pointToLayer: (_f, latlng) =>
          L.circleMarker(latlng, {
            pane,
            radius: def.radius ?? 5,
            opacity: def.opacity,
            color: def.color,
            weight: def.weight ?? 1.5,
            fillColor: def.color,
            fillOpacity: 0.75 * def.opacity,
          }),
      });
      // One damaged shape must not stop the rest of the layer from drawing.
      const guarded = layer as unknown as {
        createNewLayer: (f: unknown) => L.Layer | undefined;
        _updateLayer: (existing: unknown, f: unknown) => void;
      };
      const create = guarded.createNewLayer.bind(layer);
      const update = guarded._updateLayer.bind(layer);
      // A shape repeated in a later response is already drawn; a failed redraw keeps it.
      guarded._updateLayer = (existing, feature) => {
        try {
          update(existing, feature);
        } catch {
          /* keep the shape drawn from the first response */
        }
      };
      guarded.createNewLayer = (feature) => {
        try {
          return create(feature);
        } catch {
          failed();
          return undefined;
        }
      };
      layer.bindPopup((l) => {
        const props = (l as unknown as { feature?: { properties?: Record<string, unknown> } })
          .feature?.properties;
        return propsPopup(props);
      });
      return layer;
    }
    case "esri-dynamic": {
      if (!def.url) return null;
      const path = servicePath(def.url);
      const id = path?.id;
      const layer = esri.dynamicMapLayer({
        pane,
        url: path?.root ?? def.url,
        opacity: def.opacity,
        f: "image",
        attribution: escapeHtml(new URL(def.url).hostname),
        ...(id != null ? { layers: [id] } : {}),
        ...(id != null && def.arcFilter ? { layerDefs: { [id]: whereClause(def.arcFilter) } } : {}),
      });
      // An image still loading when the layer is removed must not report back to it.
      layer.on("remove", () => {
        map.eachLayer((child) => {
          if (child instanceof L.ImageOverlay && child.options.pane === pane) {
            child.off();
            map.removeLayer(child);
          }
        });
      });
      return layer;
    }
    case "tile": {
      if (!def.url) return null;
      return L.tileLayer(def.url, {
        pane,
        opacity: def.opacity,
        maxZoom: def.maxZoom ?? 19,
        ...(def.attribution ? { attribution: def.attribution } : {}),
      });
    }
    case "wms": {
      if (!def.url || !def.wmsLayers) return null;
      // Some servers accept only one WMS version; a "version" in the link selects it.
      const service = new URL(def.url);
      const version = service.searchParams.get("version");
      service.searchParams.delete("version");
      return L.tileLayer.wms(service.toString(), {
        pane,
        layers: def.wmsLayers,
        format: "image/png",
        transparent: true,
        opacity: def.opacity,
        ...(version ? { version } : {}),
      });
    }

    case "geojson": {
      if (!def.geojson && !def.url) return null;
      if (def.geojson) {
        const clusters = clusterPoints(
          map,
          def.geojson,
          def.color,
          def.opacity,
          propsPopup,
          pane,
          def.radius,
          def.weight,
        );
        if (clusters) return clusters;
      }
      // Dense local vectors use a dedicated canvas. Small datasets use SVG so
      // transparent areas remain clickable through to the layers underneath.
      const data = def.geojson;
      const geometry = data?.type === "Feature" ? data.geometry : data;
      const dense =
        (data?.type === "FeatureCollection" && data.features.length >= 1000) ||
        (geometry?.type === "LineString" && geometry.coordinates.length >= 5000) ||
        (geometry?.type === "Polygon" && (geometry.coordinates[0]?.length ?? 0) >= 5000);
      const renderer = dense ? L.canvas({ pane }) : null;
      if (renderer) signal.addEventListener("abort", () => renderer.remove(), { once: true });
      const layer = L.geoJSON(def.geojson ?? undefined, {
        pane,
        ...(renderer ? { renderer } : {}),
        style: () => ({
          opacity: def.opacity,
          color: def.color,
          weight: def.weight ?? 2,
          fillColor: def.color,
          fillOpacity: (def.fillOpacity ?? 0.25) * def.opacity,
        }),
        pointToLayer: (_f, latlng) =>
          L.circleMarker(latlng, {
            pane,
            ...(renderer ? { renderer } : {}),
            radius: def.radius ?? 5,
            opacity: def.opacity,
            color: def.color,
            weight: def.weight ?? 1.5,
            fillColor: def.color,
            fillOpacity: 0.75 * def.opacity,
          }),
        onEachFeature: (feature, layer) => {
          layer.bindPopup(() => propsPopup(feature.properties));
        },
      });
      // URL-based GeoJSON (live feeds, hosted files): fetch, then populate.
      if (!def.geojson && def.url) {
        fetchMapGeoJSON(def.url, signal)
          .then((data: GeoJSON.GeoJSON) => {
            if (signal.aborted) return;
            // Large point files draw as clusters, the same as uploaded ones.
            const clusters = clusterPoints(
              map,
              data,
              def.color,
              def.opacity,
              propsPopup,
              pane,
              def.radius,
              def.weight,
            );
            if (clusters) {
              Object.assign(layer, {
                setOpacity: (value: number) => clusters.setOpacity(value),
                getBounds: () => clusters.getBounds(),
              });
              layer.addLayer(clusters);
              return;
            }
            // Add feature-by-feature so one malformed geometry can't break the layer.
            if (data.type === "FeatureCollection") {
              for (const f of data.features) {
                try {
                  layer.addData(f);
                } catch {
                  failed();
                }
              }
            } else {
              layer.addData(data);
            }
          })
          .catch(() => {
            if (!signal.aborted) failed();
          });
      }
      return layer;
    }
  }
}

export default function LeafletMap({
  track,
  basemapId,
  overlays,
  fitLayer,
  bounds,
  flyTo,
  drawMode = null,
  drawings = [],
  editing,
  onSelect,
  readOnly = false,
  onDrawingAdd,
  onDrawEnd,
  onViewChange,
  view,
}: Props) {
  const { ask, dialog } = useMapPrompt();
  const drawingsGroupRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.Layer | null>(null);
  const [draft, setDraft] = useState<LatLng[]>([]);
  const cbRef = useRef({ onDrawingAdd, onDrawEnd, onViewChange, drawMode, onSelect });
  cbRef.current = { onDrawingAdd, onDrawEnd, onViewChange, drawMode, onSelect };
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapRef = useRef<L.TileLayer | null>(null);
  const [limited, setLimited] = useState<OverlayLayer | null>(null);
  const [failure, setFailure] = useState<OverlayLayer | null>(null);
  const [retry, setRetry] = useState(0);
  const overlayRefs = useRef<
    Map<string, { def: OverlayLayer; layer: L.Layer; pane: string; controller: AbortController }>
  >(new Map());
  const markerRef = useRef<L.Marker | null>(null);
  const locationMarkerRef = useRef<L.Marker | null>(null);
  const [locationControl, setLocationControl] = useState<HTMLElement | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [coords, setCoords] = useState(DEFAULT_MAP_VIEW);

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [DEFAULT_MAP_VIEW.lat, DEFAULT_MAP_VIEW.lng],
      zoom: DEFAULT_MAP_VIEW.zoom,
      zoomControl: false,
      // SVG lets pointer events reach paths underneath other transparent panes.
      preferCanvas: false,
      worldCopyJump: true,
    });
    const stack = map.createPane("datasets");
    stack.style.zIndex = "350";
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.scale({ position: "bottomright", imperial: false }).addTo(map);
    const location = new L.Control({ position: "bottomright" });
    location.onAdd = () => {
      const host = L.DomUtil.create("div", "leaflet-control-location");
      L.DomEvent.disableClickPropagation(host);
      L.DomEvent.disableScrollPropagation(host);
      setLocationControl(host);
      return host;
    };
    location.addTo(map);
    let lastMove = -Infinity;
    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      const now = performance.now();
      if (now - lastMove < 50) return;
      lastMove = now;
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
        void ask("Annotation text", "", 4096).then((label) => {
          if (label)
            cbRef.current.onDrawingAdd?.({
              id: `drw-${Date.now()}`,
              kind: "note",
              points: [pt],
              label,
            });
          cbRef.current.onDrawEnd?.();
        });
        return;
      }
      setDraft((prev) => [...prev, pt]);
    });
    drawingsGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    cbRef.current.onViewChange?.({ ...DEFAULT_MAP_VIEW });
    const activeLayers = overlayRefs.current;
    return () => {
      for (const entry of activeLayers.values()) entry.controller.abort();
      activeLayers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [ask]);

  function locateUser() {
    const map = mapRef.current;
    if (!map || locating) return;
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError("Location isn't available in this browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) => {
        if (mapRef.current !== map) return;
        setLocating(false);
        const point: L.LatLngTuple = [position.latitude, position.longitude];
        if (locationMarkerRef.current) map.removeLayer(locationMarkerRef.current);
        locationMarkerRef.current = L.marker(point, {
          icon: L.divIcon({
            className: "map-location-marker",
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        })
          .addTo(map)
          .bindTooltip("Your current location");
        map.setView(point, 16);
      },
      (error) => {
        if (mapRef.current !== map) return;
        setLocating(false);
        setLocationError(
          error.code === 1
            ? "Location access was denied. Allow location for this site in your browser, then try again."
            : error.code === 3
              ? "Finding your location took too long. Please try again."
              : "Your location couldn't be found. Check your device's location settings and try again.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  useEffect(() => {
    const map = mapRef.current;
    const last = track.at(-1);
    if (!map || !last) return;
    const group = L.layerGroup([
      L.polyline(track, { color: "#ef4444", weight: 4 }),
      L.circleMarker(last, { radius: 6, color: "white", fillColor: "#ef4444", fillOpacity: 1 }),
    ]).addTo(map);
    return () => {
      group.remove();
    };
  }, [track]);

  // Basemap sync
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const def = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0];
    if (!def) return;
    if (basemapRef.current) map.removeLayer(basemapRef.current);
    const options = {
      attribution: def.attribution,
      maxZoom: def.maxZoom,
      ...(def.maxNativeZoom ? { maxNativeZoom: def.maxNativeZoom } : {}),
    };
    basemapRef.current = (
      def.wmsLayers
        ? L.tileLayer.wms(def.url, { ...options, layers: def.wmsLayers, format: "image/png" })
        : L.tileLayer(def.url, options)
    ).addTo(map);
  }, [basemapId]);

  // Overlays sync
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const def of overlays) {
      seen.add(def.id);

      const existing = overlayRefs.current.get(def.id);
      if (existing?.def === def) continue;
      if (existing && def.visible && sameSource(existing.def, def)) {
        if (failure === existing.def) setFailure(def);
        existing.def = def;
        setLayerOpacity(existing.layer, def.opacity, def.fillOpacity);
        continue;
      }
      if (existing) {
        existing.controller.abort();
        map.removeLayer(existing.layer);
        overlayRefs.current.delete(def.id);
      }
      if (!def.visible) continue;
      const controller = new AbortController();
      const failed = () => {
        const active = overlayRefs.current.get(def.id);
        if (active?.controller === controller) setFailure(active.def);
      };
      // Reuse pane slots across toggles and changes of project.
      const used = new Set(Array.from(overlayRefs.current.values(), (entry) => entry.pane));
      let slot = 0;
      while (used.has("dataset" + slot)) slot++;
      const pane = "dataset" + slot;
      if (!map.getPane(pane)) map.createPane(pane, map.getPane("datasets"));
      const layer = buildOverlay(map, pane, def, failed, controller.signal);
      if (!layer) continue;
      overlayRefs.current.set(def.id, { def, layer, pane, controller });
      if (layer instanceof L.GeoJSON) {
        layer.on("layeradd", ({ layer: child }) => {
          const current = overlayRefs.current.get(def.id);
          if (current && current.def.opacity !== def.opacity && child instanceof L.Path) {
            const opacity = current.def.opacity;
            child.setStyle({
              opacity,
              fillOpacity:
                opacity *
                (child instanceof L.CircleMarker ? 0.75 : (current.def.fillOpacity ?? 0.25)),
            });
          }
        });
      }
      layer.on("requesterror tileerror error", failed);
      layer.on("drawlimitexceeded", () => {
        const current = overlayRefs.current.get(def.id);
        if (current?.controller === controller) setLimited(current.def);
      });
      try {
        layer.addTo(map);
      } catch {
        failed();
      }
    }
    for (const [id, entry] of overlayRefs.current) {
      if (!seen.has(id)) {
        entry.controller.abort();
        map.removeLayer(entry.layer);
        overlayRefs.current.delete(id);
      }
    }
    // List order is top first, while saved overlay order is bottom first.
    overlays.forEach((def, index) => {
      const entry = overlayRefs.current.get(def.id);
      const pane = entry && map.getPane(entry.pane);
      if (pane) pane.style.zIndex = String(index);
    });
  }, [overlays, retry, failure]);

  useEffect(() => {
    if (bounds) mapRef.current?.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  }, [bounds]);

  useEffect(() => {
    if (!fitLayer) return;
    const layer = overlayRefs.current.get(fitLayer)?.layer;
    if (layer instanceof L.FeatureGroup && layer.getBounds().isValid()) {
      mapRef.current?.fitBounds(layer.getBounds(), { padding: [40, 40], maxZoom: 16 });
    }
  }, [fitLayer]);

  // Drawing mode: crosshair cursor, no double-click zoom, reset draft
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setDraft(editing?.points ?? []);
    map.getContainer().style.cursor = drawMode ? "crosshair" : "";
    if (drawMode) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
  }, [drawMode, editing]);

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
    const preview = L.layerGroup([layer]).addTo(map);
    draftLayerRef.current = preview;
    draft.forEach((point, index) => {
      const marker = L.marker(point, {
        draggable: true,
        title: `Drag vertex ${index + 1}`,
        icon: L.divIcon({ className: "map-vertex", iconSize: [36, 36] }),
      }).addTo(preview);
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng();
        setDraft((points) => points.map((p, i): LatLng => (i === index ? [lat, lng] : p)));
      });
    });
  }, [draft, drawMode]);

  // Saved drawings
  useEffect(() => {
    const group = drawingsGroupRef.current;
    if (!group) return;
    group.clearLayers();
    for (const d of drawings) {
      if (editing?.id === d.id) continue;
      const color = d.color ?? DRAWING_COLOR;
      const style = { color, weight: 2.5, fillOpacity: 0.2 };
      const layer =
        d.kind === "note"
          ? L.circleMarker(d.points[0]!, {
              radius: 6,
              color,
              fillColor: color,
              fillOpacity: 0.9,
            })
          : d.kind === "area"
            ? L.polygon(d.points, style)
            : L.polyline(d.points, style);
      const text = drawingLabel(d);
      if (text)
        layer.bindTooltip(escapeHtml(text), {
          permanent: d.showLabel !== false,
          direction: "top",
          className: "font-semibold",
        });
      if (readOnly) {
        layer.bindPopup(
          `<strong>${escapeHtml(text)}</strong>${
            d.note
              ? `<div style="margin-top:4px;white-space:pre-wrap;max-height:200px;overflow:auto">${escapeHtml(d.note)}</div>`
              : ""
          }`,
        );
      } else if (!drawMode) {
        layer.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
          cbRef.current.onSelect?.(d);
        });
      }
      group.addLayer(layer);
    }
  }, [drawings, drawMode, editing, readOnly]);

  // Jump to a saved view
  useEffect(() => {
    if (view && mapRef.current) mapRef.current.setView([view.lat, view.lng], view.zoom);
  }, [view]);

  function finishDraft() {
    const min = drawMode === "area" ? 3 : 2;
    if (drawMode && drawMode !== "note" && draft.length >= min) {
      onDrawingAdd?.({
        ...editing,
        id: editing?.id ?? `drw-${Date.now()}`,
        kind: drawMode,
        points: draft,
      });
    }
    setDraft([]);
    onDrawEnd?.();
  }

  const liveMeasure =
    drawMode === "area" ? formatArea(polygonArea(draft)) : formatDistance(pathLength(draft));

  // Fly-to + marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markerRef.current?.remove();
    if (!flyTo) return;
    map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom, { duration: 1.2 });

    markerRef.current = L.marker([flyTo.lat, flyTo.lng])
      .addTo(map)
      .bindPopup(escapeHtml(flyTo.label))
      .openPopup();
  }, [flyTo]);

  return (
    <div className="relative h-full w-full">
      {dialog}
      <div ref={containerRef} className="h-full w-full" />
      {locationControl &&
        createPortal(
          <Button
            variant="outline"
            size="icon"
            className="map-location-button text-foreground"
            aria-label="Go to my current location"
            title={locating ? "Finding your location…" : "Go to my current location"}
            aria-busy={locating}
            disabled={locating}
            onClick={locateUser}
          >
            {locating ? <LoaderCircle className="motion-safe:animate-spin" /> : <LocateFixed />}
          </Button>,
          locationControl,
        )}
      <span role="status" className="sr-only">
        {locating ? "Finding your location…" : ""}
      </span>
      {limited && overlays.includes(limited) && (
        <div
          role="status"
          className="absolute bottom-10 left-2 z-[1100] max-w-[70vw] rounded bg-card p-2 text-xs text-foreground"
        >
          {limited.name} reached its feature limit. Zoom in or apply a filter.{" "}
          <button className="underline" onClick={() => setLimited(null)}>
            Dismiss
          </button>
        </div>
      )}
      {failure && overlays.includes(failure) && (
        <div
          role="alert"
          className="absolute left-2 bottom-28 z-[1100] max-w-[70vw] rounded bg-card p-2 text-xs text-foreground"
        >
          Could not fully load {failure.name}.{" "}
          <button
            className="underline"
            onClick={() => {
              overlayRefs.current.get(failure.id)?.controller.abort();
              overlayRefs.current.get(failure.id)?.layer.remove();
              overlayRefs.current.delete(failure.id);
              setFailure(null);
              setRetry((count) => count + 1);
            }}
          >
            Retry
          </button>{" "}
          <button className="underline" onClick={() => setFailure(null)}>
            Dismiss
          </button>
        </div>
      )}
      {locationError && (
        <div
          role="alert"
          className="absolute bottom-32 right-14 z-[1000] max-w-[min(20rem,calc(100%-4rem))] rounded-md border border-border bg-card px-3 py-2 text-sm text-card-foreground shadow-sm"
        >
          {locationError}
        </div>
      )}
      {drawMode && (
        <div className="absolute bottom-12 left-1/2 z-[1200] flex w-[min(230px,calc(100%-7rem))] flex-wrap justify-center sm:w-max -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
          <span className="text-muted-foreground text-center basis-full sm:basis-auto">
            {drawMode === "note"
              ? "Tap the map to place a note"
              : draft.length === 0
                ? `Tap the map to start ${drawMode === "area" ? "an area" : "a line"}`
                : liveMeasure}
          </span>
          {drawMode !== "note" && (
            <button
              type="button"
              className="min-h-11 min-w-11 rounded-md border border-border disabled:opacity-50"
              disabled={!draft.length}
              onClick={() => setDraft((points) => points.slice(0, -1))}
            >
              Undo
            </button>
          )}
          {drawMode !== "note" && (
            <button
              type="button"
              disabled={draft.length < (drawMode === "area" ? 3 : 2)}
              onClick={finishDraft}
              className="min-h-11 rounded-md disabled:opacity-50 bg-primary px-2 py-1 font-semibold text-primary-foreground"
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
            className="min-h-11 rounded-md border border-border px-2 py-1"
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
