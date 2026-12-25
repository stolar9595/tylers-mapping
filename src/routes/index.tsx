import { useTrack } from "@/hooks/useTrack";
import { GisTools, type Tool } from "@/components/GisTools";
import { reorder, type Bookmark, type Bounds } from "@/lib/gis";
import { useMapPrompt } from "@/components/useMapPrompt";
import { deleteUpload, loadUploads, storeUpload } from "@/lib/upload-store";
import { importDeviceFile } from "@/lib/device-import";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWebMCP } from "use-webmcp-tool";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";
import { loadCatalogSelection, saveCatalogSelection } from "@/lib/dataset-catalog";
import { catalogToOverlay, listCatalogDatasets } from "@/lib/catalog.functions";
import { DEFAULT_BASEMAP_ID, DEFAULT_MAP_VIEW } from "@/lib/geographic-preference";

import { datasetFileName } from "@/lib/dataset-file";
import { safeServiceUrl } from "@/lib/map-state";
import { useBlocker } from "@tanstack/react-router";

import { BasemapSwitcher, LayerPanel, SearchBox } from "@/components/MapPanels";
import type { DrawMode, FlyToTarget, MapView } from "@/components/LeafletMap";
import { DrawToolbar, SessionControls } from "@/components/MapTools";
import { DrawingEditor } from "@/components/DrawingEditor";
import { Legend } from "@/components/Legend";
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
  type OverlayLayer,
} from "@/lib/map-layers";

// Leaflet is browser-only: lazy-loaded and rendered behind <ClientOnly>.
const LeafletMap = lazy(() => import("@/components/LeafletMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GIS Map Viewer — Canadian Maps & Open Data" },
      {
        name: "description",
        content:
          "Explore Canada with NRCan topographic maps, Canadian weather radar, ArcGIS and WMS layers, place search, and GeoJSON, CSV, KML and shapefile imports.",
      },
      { property: "og:title", content: "GIS Map Viewer — Canadian Maps & Open Data" },
      {
        property: "og:description",
        content:
          "Canadian topographic maps, lakes, rivers and weather radar alongside worldwide GIS layers and your own datasets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MapViewerPage,
});

function MapViewerPage() {
  const [basemapId, setBasemapId] = useState(DEFAULT_BASEMAP_ID);
  const [overlays, setOverlays] = useState<OverlayLayer[]>(STARTER_LAYERS);
  const [flyTo, setFlyTo] = useState<FlyToTarget | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { ask, dialog } = useMapPrompt();
  const [editing, setEditing] = useState<Drawing | null>(null);
  const [selected, setSelected] = useState<Drawing | null>(null);
  const [drawMode, setDrawMode] = useState<DrawMode>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [tool, setTool] = useState<{ name: Tool; layerId?: string; view: MapView } | null>(null);
  function openTool(name: Tool, layerId?: string) {
    setMenuOpen(false);
    setTool({
      name,
      ...(layerId ? { layerId } : {}),
      view: { ...(viewRef.current ?? DEFAULT_MAP_VIEW) },
    });
  }
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const viewRef = useRef<MapView | null>({ ...DEFAULT_MAP_VIEW });
  const [jumpView, setJumpView] = useState<MapView | null>(null);
  const [session, setSession] = useState<{
    id: string | null;
    name: string | null;
    isMine: boolean;
    isPublic: boolean;
  }>({ id: null, name: null, isMine: true, isPublic: false });

  const track = useTrack();
  const [dirty, setDirty] = useState(false);
  const [fitLayer, setFitLayer] = useState<string | null>(null);
  const mapGeneration = useRef(0);
  const revision = useRef(0);
  function changed() {
    revision.current++;
    setDirty(true);
  }
  function discard() {
    return (!dirty && !drawMode) || window.confirm("Discard your unsaved map changes?");
  }
  useBlocker({
    shouldBlockFn: () =>
      track.active || track.points.length > 0
        ? !window.confirm("Leave and lose the GPS track and unsaved changes?")
        : !discard(),
    enableBeforeUnload: dirty || !!drawMode || track.active || track.points.length > 0,
  });

  function setMapParam(id: string | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("map", id);
    else url.searchParams.delete("map");
    window.history.replaceState(null, "", url);
  }

  async function openMap(id: string) {
    if (!discard()) return;
    const request = ++revision.current;
    const loaded = await loadSession(id).catch((err: unknown) => {
      if (request === revision.current)
        setUploadError(err instanceof Error ? err.message : "Could not load map.");
    });
    if (request !== revision.current || loaded === undefined) return;
    if (!loaded) {
      setUploadError("That map couldn't be found, or it isn't shared.");
      return;
    }
    mapGeneration.current++;
    setDirty(false);
    setEditing(null);
    setDrawMode(null);
    setFlyTo(null);
    setFitLayer(null);
    setUploadError(null);
    const st = loaded.state;
    setBasemapId(st.basemapId ?? DEFAULT_BASEMAP_ID);
    setOverlays(st.overlays ?? STARTER_LAYERS);
    setBookmarks(st.bookmarks ?? []);
    setTool(null);
    setDrawings(st.drawings ?? []);
    setJumpView({ ...(st.view ?? DEFAULT_MAP_VIEW) });
    setSession({ id, name: loaded.name, isMine: loaded.isMine, isPublic: loaded.isPublic });
    setMapParam(id);
  }

  async function saveMap(asNew: boolean) {
    const state: MapState = { basemapId, overlays, drawings, bookmarks, view: viewRef.current };
    let name = session.name ?? "";
    if (asNew || !session.id) {
      const entered = await ask("Name this map", name || "My map", 120);
      if (!entered) throw new Error("Save cancelled");
      name = entered;
    }
    if (
      !asNew &&
      session.isPublic &&
      !window.confirm(
        "Update the public map? All layers, uploaded data, notes, bookmarks and the current view will be public.",
      )
    )
      throw new Error("Save cancelled");
    const request = revision.current;
    const id = await saveSession(asNew ? null : session.id, name, state);
    if (request !== revision.current) return;
    mapGeneration.current++;
    setDirty(false);
    setSession((s) => ({ id, name, isMine: true, isPublic: asNew ? false : s.isPublic }));
    setMapParam(id);
  }

  async function shareMap(embed = false) {
    if (!session.id) return;
    if (!session.isPublic) {
      if (dirty) throw new Error("Save your changes before sharing.");
      if (
        !window.confirm(
          "Make this map public? Anyone can read its saved layers, uploaded data, notes, bookmarks and map view.",
        )
      )
        throw new Error("Sharing cancelled.");
      const saved = await loadSession(session.id);
      if (!saved?.isMine) throw new Error("Unable to verify saved map.");
      await setSessionPublic(session.id, true);
    }
    setSession((s) => ({ ...s, isPublic: true }));
    const { origin } = window.location;
    const title = (session.name ?? "Map").replace(/[<>"&]/g, "");
    const text = embed
      ? `<iframe src="${origin}/embed/${session.id}" title="${title}" width="100%" height="480" style="border:0" loading="lazy" allow="fullscreen"></iframe>`
      : `${origin}/?map=${session.id}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      throw new Error(`Map shared. Copy this ${embed ? "code" : "link"}: ${text}`);
    }
  }

  function newMap() {
    if (!discard()) return;
    revision.current++;
    mapGeneration.current++;
    setDirty(false);
    setFitLayer(null);
    setEditing(null);
    setDrawMode(null);
    setUploadError(null);
    setBasemapId(DEFAULT_BASEMAP_ID);
    setFlyTo(null);
    setJumpView({ ...DEFAULT_MAP_VIEW });
    viewRef.current = { ...DEFAULT_MAP_VIEW };
    setOverlays(STARTER_LAYERS);
    setBookmarks([]);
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
    let active = true;
    const generation = mapGeneration.current;
    void loadUploads()
      .then((uploads) => {
        if (!active || generation !== mapGeneration.current || !uploads.length) return;
        setOverlays((prev) => [
          ...prev,
          ...uploads
            .filter((u) => !prev.some((o) => o.id === u.id))
            .map((u): OverlayLayer => ({ ...u, type: "geojson", visible: true, opacity: 0.9 })),
        ]);
      })
      .catch(() => {
        if (active) setUploadError("Could not restore uploads from device storage.");
      });
    return () => {
      active = false;
    };
  }, []);

  // Datasets picked from the (database-backed) catalog page.
  const fetchCatalog = useServerFn(listCatalogDatasets);
  const {
    data: catalog,
    isError: catalogError,
    refetch: retryCatalog,
  } = useQuery({
    queryKey: ["catalog-datasets"],
    queryFn: () => fetchCatalog(),
  });

  useEffect(() => {
    if (!catalog) return;
    if (new URLSearchParams(window.location.search).has("map")) return;
    const ids = loadCatalogSelection();
    if (ids.length === 0) return;
    const layers = catalog.filter((d) => ids.includes(d.id)).map(catalogToOverlay);
    setOverlays((prev) => [...prev, ...layers.filter((l) => !prev.some((o) => o.id === l.id))]);
  }, [catalog]);

  function addTileOverlay(id: string): string | null {
    const def = OSM_TILE_OVERLAYS.find((t) => t.id === id);
    if (!def) return "Unknown tile layer.";
    if (overlays.some((o) => o.id === def.id)) return "That layer is already added.";
    changed();
    setOverlays((prev) => [...prev, tileOverlayToLayer(def)]);
    return null;
  }

  function patch(id: string, change: Partial<OverlayLayer>) {
    changed();
    setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...change } : o)));
  }

  function changeBasemap(id: string) {
    if (typeof id !== "string" || !BASEMAPS.some((b) => b.id === id))
      throw new Error("Unknown basemap; use an ID from read_map_view.");
    changed();
    setBasemapId(id);
  }

  function setLayerVisible(id: string, visible: boolean) {
    if (typeof id !== "string" || typeof visible !== "boolean")
      throw new Error("A layer ID and boolean visible value are required.");
    const layer = overlays.find((o) => o.id === id);
    if (!layer) throw new Error("That layer is not in the current map.");
    patch(id, { visible });
  }

  useWebMCP({
    name: "read_map_view",
    description:
      "Read the current map's layer IDs, visibility, basemap choices and drawing count, including unsaved local layers.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: () =>
      runWebMCPTool(
        "read_map_view",
        () =>
          `Basemap: ${basemapId}. Choices: ${BASEMAPS.map((b) => `${b.id}: ${b.name}`).join("; ")}. Drawings: ${drawings.length}. Layers:\n${overlays.map((l) => `${l.id}: ${l.name} (${l.visible ? "shown" : "hidden"})`).join("\n")}`,
      ),
  });
  useWebMCP({
    name: "set_map_basemap",
    description:
      "Change the current map's basemap using a basemap ID returned by read_map_view; does not save the map.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Basemap ID from read_map_view." } },
      required: ["id"],
      additionalProperties: false,
    },
    execute: ({ id }: { id: string }) =>
      runWebMCPTool("set_map_basemap", () => {
        changeBasemap(id);
        return "Basemap updated in the current view.";
      }),
  });
  useWebMCP({
    name: "set_layer_visibility",
    description:
      "Show or hide an existing layer in the current map; use a layer ID from read_map_view. Does not save the map.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Layer ID from read_map_view." },
        visible: { type: "boolean", description: "True to show the layer; false to hide it." },
      },
      required: ["id", "visible"],
      additionalProperties: false,
    },
    execute: ({ id, visible }: { id: string; visible: boolean }) =>
      runWebMCPTool("set_layer_visibility", () => {
        setLayerVisible(id, visible);
        return "Layer visibility updated.";
      }),
  });

  function storageFailed() {
    setUploadError(
      "Device storage unavailable or full. Upload changes may be lost on reload. Save your map before leaving.",
    );
  }

  function removeLayer(id: string) {
    changed();
    const next = overlays.filter((o) => o.id !== id);
    setOverlays(next);
    if (!session.id && overlays.some((o) => o.id === id && o.geojson))
      void deleteUpload(id).catch(storageFailed);
    if (!session.id) saveCatalogSelection(loadCatalogSelection().filter((catId) => catId !== id));
  }

  function addServiceLayer(url: string, wmsLayers: string): string | null {
    if (!url) return "Enter a service URL.";
    if (!safeServiceUrl(url)) return "Use an HTTPS URL without credentials or access tokens.";
    const type = detectServiceType(url);
    if (!type)
      return "Unrecognized service. Use an ArcGIS FeatureServer/MapServer URL or a WMS endpoint.";
    if (type === "wms" && !wmsLayers) return "Enter the WMS layer name(s).";
    if (overlays.some((o) => o.url === url)) return "That layer is already added.";
    const id = `svc-${Date.now()}`;
    const name =
      new URL(url).pathname.split("/").filter(Boolean).slice(-2).join(" / ").slice(0, 48) ||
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
    changed();
    setOverlays((prev) => [...prev, layer]);
    return null;
  }

  async function handleUpload(file: File) {
    const request = revision.current;
    setUploading(true);
    setUploadError(null);
    try {
      const geojson = await importDeviceFile(file);
      const featureCount =
        geojson && geojson.type === "FeatureCollection" ? geojson.features.length : 1;
      if (featureCount === 0) throw new Error("No valid features found in that file.");
      const id = `upl-${Date.now()}`;
      const color = UPLOAD_COLORS[overlays.length % UPLOAD_COLORS.length]!;
      const layer: OverlayLayer = {
        id,
        name: datasetFileName(file.name),
        type: "geojson",
        geojson,
        visible: true,
        opacity: 0.9,
        color,
      };
      if (request !== revision.current)
        throw new Error("Map changed during import. Please select the file again.");
      changed();
      setOverlays((prev) => [...prev, layer]);
      if (!session.id)
        void storeUpload({ id, name: layer.name, color, geojson }).catch(storageFailed);
      setFlyTo(null);
      setFitLayer(id);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not parse that file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="map-page dark relative h-dvh w-full overflow-hidden bg-background text-foreground">
      {dialog}
      {track.active && (
        <button
          className="absolute top-20 left-1/2 z-[1300] -translate-x-1/2 rounded-lg bg-red-700 p-3 text-sm font-semibold text-white"
          onClick={track.stop}
        >
          Stop GPS · {track.points.length}
        </button>
      )}
      {tool && (
        <GisTools
          field={{
            track,
            overlays,
            addImage: (layer) => {
              changed();
              setOverlays((prev) => [...prev, layer]);
              setTool(null);
              setFlyTo(null);
              if (tool.view.zoom > 9) setJumpView({ ...tool.view, zoom: 9 });
            },
          }}
          tool={tool.name}
          view={tool.view}
          layer={overlays.find((o) => o.id === tool.layerId)}
          bookmarks={bookmarks}
          update={(items) => {
            changed();
            setBookmarks(items);
          }}
          drawings={drawings}
          close={() => setTool(null)}
          go={(v, marker) => {
            setTool(null);
            if (marker) setFlyTo({ ...v, label: [v.lat.toFixed(6), v.lng.toFixed(6)].join(", ") });
            else {
              setFlyTo(null);
              setJumpView({ ...v });
            }
          }}
          zoom={(area) => {
            setTool(null);
            setFlyTo(null);
            setBounds(area);
          }}
        />
      )}
      {/* Map (browser-only) */}
      <div className="map-surface absolute inset-0">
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
              track={track.points}
              bounds={bounds}
              fitLayer={fitLayer}
              drawMode={drawMode}
              drawings={drawings}
              editing={editing}
              onSelect={setSelected}
              onDrawingAdd={(d) => {
                changed();
                setDrawings((prev) =>
                  prev.some((item) => item.id === d.id)
                    ? prev.map((item) => (item.id === d.id ? d : item))
                    : [...prev, d],
                );
              }}
              onDrawEnd={() => {
                setEditing(null);
                setDrawMode(null);
              }}
              onViewChange={(v) => (viewRef.current = v)}
              view={jumpView}
            />
          </Suspense>
        </ClientOnly>
      </div>

      {selected && (
        <DrawingEditor
          key={selected.id}
          drawing={selected}
          onClose={() => setSelected(null)}
          onSave={(next) => {
            changed();
            setDrawings((prev) => prev.map((d) => (d.id === next.id ? next : d)));
            setSelected(null);
          }}
          onDelete={() => {
            changed();
            setDrawings((prev) => prev.filter((d) => d.id !== selected.id));
            setSelected(null);
          }}
          onReshape={() => {
            setEditing(selected);
            setDrawMode(selected.kind);
            setSelected(null);
          }}
        />
      )}
      {!drawMode && (
        <Legend
          overlays={overlays}
          drawings={drawings}
          className="absolute bottom-8 right-14 z-[1050]"
        />
      )}
      {(uploadError || (catalogError && loadCatalogSelection().length > 0)) && (
        <div
          role="alert"
          className="absolute left-2 bottom-16 z-[1250] max-w-[75vw] rounded bg-card p-3 text-sm text-foreground"
        >
          {uploadError ? (
            <>
              {uploadError}{" "}
              <button className="underline" onClick={() => setUploadError(null)}>
                Dismiss
              </button>
            </>
          ) : (
            <>
              Catalog unavailable.{" "}
              <button className="underline" onClick={() => void retryCatalog()}>
                Retry
              </button>
            </>
          )}
        </div>
      )}
      <ResponsiveMapControls
        open={menuOpen}
        onOpenChange={setMenuOpen}
        header={
          <header className="flex min-w-0 flex-col gap-2 sm:max-w-80">
            <div className="map-tool-panel pointer-events-auto w-full sm:w-fit rounded-xl border border-border bg-card/90 px-3 py-2 shadow-lg backdrop-blur">
              <h1 className="text-sm font-bold tracking-tight text-foreground">GIS Map Viewer</h1>
              <p className="text-[11px] text-muted-foreground">
                Canada · NRCan · Weather · OpenStreetMap
              </p>
              <Link
                to="/catalog"
                className="mt-1 inline-block text-[11px] font-semibold text-primary hover:underline"
              >
                Browse dataset catalog →
              </Link>
            </div>

            <SearchBox
              onPick={(r) => {
                setFlyTo({ ...r, zoom: 12 });
                setMenuOpen(false);
              }}
            />
            <div className="map-tool-panel map-shortcuts layer-actions pointer-events-auto grid grid-cols-2 gap-1 rounded-xl border bg-card/95 p-1 text-xs">
              {(["Coordinates", "Bookmarks", "Measurements", "Export", "Field tools"] as const).map(
                (name) => (
                  <button key={name} onClick={() => openTool(name)}>
                    {name}
                  </button>
                ),
              )}
            </div>
            <SessionControls
              currentId={session.id}
              currentName={session.name}
              isMine={session.isMine}
              isPublic={session.isPublic}
              onSave={saveMap}
              onShare={() => shareMap()}
              onEmbed={() => shareMap(true)}
              onPrivate={async () => {
                if (!session.id) return;
                await setSessionPublic(session.id, false);
                setSession((s) => (s.id === session.id ? { ...s, isPublic: false } : s));
              }}
              onDeleted={() => {
                setSession({ id: null, name: null, isPublic: false, isMine: true });
                setMapParam(null);
                changed();
              }}
              onOpen={(id) => {
                void openMap(id);
                setMenuOpen(false);
              }}
              onNew={newMap}
            />
            <DrawToolbar
              mode={drawMode}
              onMode={(mode) => {
                setEditing(null);
                setDrawMode(mode);
                if (mode) setMenuOpen(false);
              }}
              drawingCount={drawings.length}
              onClear={() => {
                if (window.confirm("Clear all drawings?")) {
                  changed();
                  setEditing(null);
                  setDrawMode(null);
                  setDrawings([]);
                }
              }}
            />
          </header>
        }

        layers={
          <div className="flex min-w-0 flex-col items-stretch gap-2 sm:items-end">
            <LayerPanel
              actions={{
                move: (id, delta) => {
                  changed();
                  setOverlays((prev) => reorder(prev, id, delta));
                },
                style: patch,
                table: (id) => openTool("Attributes", id),
                toggleGroup: (name, visible) => {
                  changed();
                  setOverlays((prev) =>
                    prev.map((o) => (o.group === name ? { ...o, visible } : o)),
                  );
                },
              }}
              overlays={overlays}
              uploading={uploading}
              onToggle={(id) => {
                const layer = overlays.find((o) => o.id === id);
                if (layer) setLayerVisible(id, !layer.visible);
              }}
              onOpacity={(id, opacity) => patch(id, { opacity })}
              onRemove={removeLayer}
              onAddArc={(choices) => {
                const unique = Array.from(new Map(choices.map((c) => [c.url, c])).values());
                const additions = unique.map((choice, i): OverlayLayer => ({
                  ...choice,
                  id: "svc-" + crypto.randomUUID(),
                  visible: true,
                  opacity: 0.85,
                  color: UPLOAD_COLORS[(overlays.length + i) % UPLOAD_COLORS.length]!,
                }));
                changed();
                setOverlays((prev) => [
                  ...prev,
                  ...additions.filter((a) => !prev.some((o) => o.url === a.url)),
                ]);
              }}
              onFilter={(id, filter) => {
                changed();
                setOverlays((prev) =>
                  prev.map((layer) => {
                    if (layer.id !== id) return layer;
                    const next = { ...layer };
                    if (filter) next.arcFilter = filter;
                    else delete next.arcFilter;
                    return next;
                  }),
                );
              }}
              onAddUrl={addServiceLayer}
              onAddTile={addTileOverlay}
              onUploadFile={handleUpload}
            />
          </div>
        }
        basemap={<BasemapSwitcher value={basemapId} onChange={changeBasemap} />}
      />
    </div>
  );
}
