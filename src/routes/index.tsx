import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWebMCP } from "use-webmcp-tool";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";
import { loadCatalogSelection, saveCatalogSelection } from "@/lib/dataset-catalog";
import { catalogToOverlay, listCatalogDatasets } from "@/lib/catalog.functions";

import Papa from "papaparse";
import type * as GeoJSON from "geojson";

import { BasemapSwitcher, LayerPanel, SearchBox } from "@/components/MapPanels";
import type { DrawMode, FlyToTarget, MapView } from "@/components/LeafletMap";
import { DrawToolbar, SessionControls } from "@/components/MapTools";
import { ResponsiveMapControls } from "@/components/ResponsiveMapControls";
import { loadSession, saveSession, setSessionPublic, type MapState } from "@/lib/map-sessions";
import type { Drawing } from "@/lib/measure";
import {
  BASEMAPS,
  OSM_TILE_OVERLAYS,
  STARTER_LAYERS,
  tileOverlayToLayer,
  UPLOAD_COLORS,
  detectServiceType,
  loadStoredUploads,
  saveStoredUploads,
  type OverlayLayer,
  type StoredUpload,
} from "@/lib/map-layers";

// Leaflet is browser-only: lazy-loaded and rendered behind <ClientOnly>.
const LeafletMap = lazy(() => import("@/components/LeafletMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GIS Map Viewer — Explore ArcGIS & Open Data Layers" },
      {
        name: "description",
        content:
          "Interactive map viewer with ArcGIS FeatureServer/MapServer and WMS layers, place search, and GeoJSON/CSV uploads. No API key required.",
      },
      { property: "og:title", content: "GIS Map Viewer — Explore ArcGIS & Open Data Layers" },
      {
        property: "og:description",
        content:
          "Layer public GIS data from ArcGIS and WMS services, search places, and upload your own GeoJSON/CSV datasets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MapViewerPage,
});

function guessLatLngColumns(fields: string[]): { lat: string; lng: string } | null {
  const lower = fields.map((f) => f.toLowerCase().trim());
  const latIdx = lower.findIndex((f) => ["lat", "latitude", "y"].includes(f));
  const lngIdx = lower.findIndex((f) =>
    ["lng", "lon", "long", "longitude", "x"].includes(f),
  );
  if (latIdx === -1 || lngIdx === -1) return null;
  return { lat: fields[latIdx]!, lng: fields[lngIdx]! };
}

function csvToGeoJSON(text: string): GeoJSON.FeatureCollection | null {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  const fields = parsed.meta.fields ?? [];
  const cols = guessLatLngColumns(fields);
  if (!cols) return null;
  const features: GeoJSON.Feature[] = [];
  for (const row of parsed.data) {
    const lat = Number(row[cols.lat]);
    const lng = Number(row[cols.lng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: row,
    });
  }
  return { type: "FeatureCollection", features };
}

function MapViewerPage() {
  const [basemapId, setBasemapId] = useState("esri-imagery");
  const [overlays, setOverlays] = useState<OverlayLayer[]>(STARTER_LAYERS);
  const [flyTo, setFlyTo] = useState<FlyToTarget | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState<DrawMode>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const viewRef = useRef<MapView | null>(null);
  const [jumpView, setJumpView] = useState<MapView | null>(null);
  const [session, setSession] = useState<{
    id: string | null;
    name: string | null;
    isMine: boolean;
    isPublic: boolean;
  }>({ id: null, name: null, isMine: true, isPublic: false });

  function setMapParam(id: string | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("map", id);
    else url.searchParams.delete("map");
    window.history.replaceState(null, "", url);
  }

  async function openMap(id: string) {
    const loaded = await loadSession(id);
    if (!loaded) {
      setUploadError("That map couldn't be found, or it isn't shared.");
      return;
    }
    const st = loaded.state;
    setBasemapId(st.basemapId ?? "esri-imagery");
    setOverlays(st.overlays ?? STARTER_LAYERS);
    setDrawings(st.drawings ?? []);
    if (st.view) setJumpView({ ...st.view });
    setSession({ id, name: loaded.name, isMine: loaded.isMine, isPublic: loaded.isPublic });
    setMapParam(id);
  }

  async function saveMap(asNew: boolean) {
    const state: MapState = { basemapId, overlays, drawings, view: viewRef.current };
    let name = session.name ?? "";
    if (asNew || !session.id) {
      const entered = window.prompt("Name this map", name || "My map")?.trim();
      if (!entered) throw new Error("Save cancelled");
      name = entered;
    }
    const id = await saveSession(asNew ? null : session.id, name, state);
    setSession((s) => ({ id, name, isMine: true, isPublic: asNew ? false : s.isPublic }));
    setMapParam(id);
  }

  async function shareMap() {
    if (!session.id) return;
    await setSessionPublic(session.id, true);
    setSession((s) => ({ ...s, isPublic: true }));
    const url = `${window.location.origin}/?map=${session.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      throw new Error(`Map shared. Copy this link: ${url}`);
    }
  }

  function newMap() {
    setOverlays(STARTER_LAYERS);
    setDrawings([]);
    setSession({ id: null, name: null, isMine: true, isPublic: false });
    setMapParam(null);
  }

  // Open a saved/shared map from ?map=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("map");
    if (id) void openMap(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore persisted uploads after hydration (storage read must not run during SSR).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("map")) return;
    const stored = loadStoredUploads();
    if (stored.length === 0) return;
    setOverlays((prev) => [
      ...prev,
      ...stored.map(
        (u): OverlayLayer => ({
          id: u.id,
          name: u.name,
          type: "geojson",
          geojson: u.geojson,
          visible: true,
          opacity: 0.9,
          color: u.color,
        }),
      ),
    ]);
  }, []);

  // Datasets picked from the (database-backed) catalog page.
  const fetchCatalog = useServerFn(listCatalogDatasets);
  const { data: catalog } = useQuery({
    queryKey: ["catalog-datasets"],
    queryFn: () => fetchCatalog(),
  });

  useEffect(() => {
    if (!catalog) return;
    if (new URLSearchParams(window.location.search).has("map")) return;
    const ids = loadCatalogSelection();
    if (ids.length === 0) return;
    const layers = catalog.filter((d) => ids.includes(d.id)).map(catalogToOverlay);
    setOverlays((prev) => [
      ...prev,
      ...layers.filter((l) => !prev.some((o) => o.id === l.id)),
    ]);
  }, [catalog]);

  function addTileOverlay(id: string): string | null {
    const def = OSM_TILE_OVERLAYS.find((t) => t.id === id);
    if (!def) return "Unknown tile layer.";
    if (overlays.some((o) => o.id === def.id)) return "That layer is already added.";
    setOverlays((prev) => [...prev, tileOverlayToLayer(def)]);
    return null;
  }

  function patch(id: string, change: Partial<OverlayLayer>) {
    setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...change } : o)));
  }

  function changeBasemap(id: string) {
    if (typeof id !== "string" || !BASEMAPS.some((b) => b.id === id)) throw new Error("Unknown basemap; use an ID from read_map_view.");
    setBasemapId(id);
  }

  function setLayerVisible(id: string, visible: boolean) {
    if (typeof id !== "string" || typeof visible !== "boolean") throw new Error("A layer ID and boolean visible value are required.");
    const layer = overlays.find((o) => o.id === id);
    if (!layer) throw new Error("That layer is not in the current map.");
    patch(id, { visible });
  }

  useWebMCP({
    name: "read_map_view",
    description: "Read the current map's layer IDs, visibility, basemap choices and drawing count, including unsaved local layers.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: () => runWebMCPTool("read_map_view", () => `Basemap: ${basemapId}. Choices: ${BASEMAPS.map((b) => `${b.id}: ${b.name}`).join("; ")}. Drawings: ${drawings.length}. Layers:\n${overlays.map((l) => `${l.id}: ${l.name} (${l.visible ? "shown" : "hidden"})`).join("\n")}`),
  });
  useWebMCP({
    name: "set_map_basemap",
    description: "Change the current map's basemap using a basemap ID returned by read_map_view; does not save the map.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "Basemap ID from read_map_view." } }, required: ["id"], additionalProperties: false },
    execute: ({ id }: { id: string }) => runWebMCPTool("set_map_basemap", () => { changeBasemap(id); return "Basemap updated in the current view."; }),
  });
  useWebMCP({
    name: "set_layer_visibility",
    description: "Show or hide an existing layer in the current map; use a layer ID from read_map_view. Does not save the map.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "Layer ID from read_map_view." }, visible: { type: "boolean", description: "True to show the layer; false to hide it." } }, required: ["id", "visible"], additionalProperties: false },
    execute: ({ id, visible }: { id: string; visible: boolean }) => runWebMCPTool("set_layer_visibility", () => { setLayerVisible(id, visible); return "Layer visibility updated."; }),
  });

  function persistUploads(next: OverlayLayer[]) {
    const uploads: StoredUpload[] = next
      .filter((o) => !o.builtin && o.geojson)
      .map((o) => ({ id: o.id, name: o.name, color: o.color, geojson: o.geojson! }));
    saveStoredUploads(uploads);
  }

  function removeLayer(id: string) {
    setOverlays((prev) => {
      const next = prev.filter((o) => o.id !== id);
      persistUploads(next);
      saveCatalogSelection(
        loadCatalogSelection().filter((catId) => catId !== id),
      );
      return next;
    });
  }


  function addServiceLayer(url: string, wmsLayers: string): string | null {
    if (!url) return "Enter a service URL.";
    if (!/^https?:\/\//i.test(url)) return "URL must start with http:// or https://";
    const type = detectServiceType(url);
    if (!type)
      return "Unrecognized service. Use an ArcGIS FeatureServer/MapServer URL or a WMS endpoint.";
    if (type === "wms" && !wmsLayers) return "Enter the WMS layer name(s).";
    if (overlays.some((o) => o.url === url)) return "That layer is already added.";
    const id = `svc-${Date.now()}`;
    const name =
      decodeURIComponent(url.split("/").filter(Boolean).slice(-2).join(" / ")).slice(0, 48) ||
      "Service layer";
    const layer: OverlayLayer = {
      id,
      name,
      type,
      url,
      visible: true,
      opacity: 0.85,
      color: UPLOAD_COLORS[overlays.length % UPLOAD_COLORS.length]!,
    };
    if (type === "wms") layer.wmsLayers = wmsLayers;
    setOverlays((prev) => [...prev, layer]);
    return null;
  }

  async function handleUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const text = await file.text();
      let geojson: GeoJSON.GeoJSON | null = null;
      if (file.name.toLowerCase().endsWith(".csv")) {
        geojson = csvToGeoJSON(text);
        if (!geojson)
          throw new Error("CSV needs latitude/longitude columns (e.g. lat, lng).");
      } else {
        const parsed = JSON.parse(text) as GeoJSON.GeoJSON;
        geojson = parsed;
      }
      const featureCount =
        geojson && geojson.type === "FeatureCollection" ? geojson.features.length : 1;
      if (featureCount === 0) throw new Error("No valid features found in that file.");
      const id = `upl-${Date.now()}`;
      const color = UPLOAD_COLORS[overlays.length % UPLOAD_COLORS.length]!;
      const layer: OverlayLayer = {
        id,
        name: file.name.replace(/\.(geojson|json|csv)$/i, ""),
        type: "geojson",
        geojson,
        visible: true,
        opacity: 0.9,
        color,
      };
      setOverlays((prev) => {
        const next = [...prev, layer];
        persistUploads(next);
        return next;
      });
      // Zoom to the uploaded data
      const pts: [number, number][] = [];
      const collect = (g: GeoJSON.Geometry) => {
        if (g.type === "Point") pts.push(g.coordinates as [number, number]);
        else if (g.type === "MultiPoint" || g.type === "LineString")
          pts.push(...(g.coordinates as [number, number][]));
        else if (g.type === "MultiLineString" || g.type === "Polygon")
          pts.push(...(g.coordinates.flat() as [number, number][]));
        else if (g.type === "MultiPolygon")
          pts.push(...(g.coordinates.flat(2) as [number, number][]));
      };
      if (geojson.type === "FeatureCollection") {
        for (const f of geojson.features) if (f.geometry) collect(f.geometry);
      } else if (geojson.type === "Feature") {
        if (geojson.geometry) collect(geojson.geometry);
      } else {
        collect(geojson as GeoJSON.Geometry);
      }
      if (pts.length > 0) {
        const lngs = pts.map((p) => p[0]);
        const lats = pts.map((p) => p[1]);
        setFlyTo({
          lat: (Math.min(...lats) + Math.max(...lats)) / 2,
          lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
          zoom: 8,
          label: `${layer.name} (${featureCount} features)`,
        });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not parse that file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="dark relative h-dvh w-full overflow-hidden bg-background">
      {/* Map (browser-only) */}
      <div className="absolute inset-0">
        <ClientOnly
          fallback={
            <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
              Loading map…
            </div>
          }
        >
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                Loading map…
              </div>
            }
          >
            <LeafletMap
              basemapId={basemapId}
              overlays={overlays}
              flyTo={flyTo}
              drawMode={drawMode}
              drawings={drawings}
              onDrawingAdd={(d) => setDrawings((prev) => [...prev, d])}
              onDrawEnd={() => setDrawMode(null)}
              onViewChange={(v) => (viewRef.current = v)}
              view={jumpView}
            />
          </Suspense>
        </ClientOnly>
      </div>

      <ResponsiveMapControls
        open={menuOpen}
        onOpenChange={setMenuOpen}
        header={<header className="flex min-w-0 flex-col gap-2">
        <div className="map-tool-panel pointer-events-auto w-full sm:w-fit rounded-xl border border-border bg-card/90 px-3 py-2 shadow-lg backdrop-blur">
          <h1 className="text-sm font-bold tracking-tight text-foreground">GIS Map Viewer</h1>
          <p className="text-[11px] text-muted-foreground">
            ArcGIS · WMS · GeoJSON · OpenStreetMap
          </p>
          <Link
            to="/catalog"
            className="mt-1 inline-block text-[11px] font-semibold text-primary hover:underline"
          >
            Browse dataset catalog →
          </Link>
        </div>

        <SearchBox onPick={(r) => { setFlyTo({ ...r, zoom: 12 }); setMenuOpen(false); }} />
        <SessionControls
          currentId={session.id}
          currentName={session.name}
          isMine={session.isMine}
          isPublic={session.isPublic}
          onSave={saveMap}
          onShare={shareMap}
          onOpen={(id) => { void openMap(id); setMenuOpen(false); }}
          onNew={newMap}
        />
        <DrawToolbar
          mode={drawMode}
          onMode={(mode) => { setDrawMode(mode); if (mode) setMenuOpen(false); }}
          drawingCount={drawings.length}
          onClear={() => setDrawings([])}
        />
      </header>}

      layers={<div className="flex min-w-0 flex-col items-stretch gap-2 sm:items-end">
        <LayerPanel
          overlays={overlays}
          uploading={uploading}
          onToggle={(id) => {
            const layer = overlays.find((o) => o.id === id);
            if (layer) setLayerVisible(id, !layer.visible);
          }}
          onOpacity={(id, opacity) => patch(id, { opacity })}
          onRemove={removeLayer}
          onAddUrl={addServiceLayer}
          onAddTile={addTileOverlay}
          onUploadFile={handleUpload}
        />
        {uploadError && (
          <div className="pointer-events-auto max-w-80 rounded-lg border border-destructive/50 bg-card/95 px-3 py-2 text-xs text-destructive shadow-lg">
            {uploadError}
          </div>
        )}
      </div>}
      basemap={<BasemapSwitcher value={basemapId} onChange={changeBasemap} />}
      />
    </div>
  );
}
