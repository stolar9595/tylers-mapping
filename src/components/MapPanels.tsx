import { LayerActions, type LayerActionsProps } from "./LayerActions";
import { ArcPicker, ArcTools, ArcSearch } from "./ArcGIS";
import { itemId, type ArcChoice, type ArcFilter } from "@/lib/arcgis";
import { useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Map as MapIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import {
  BASEMAPS,
  OSM_TILE_OVERLAYS,
  detectServiceType,
  type OverlayLayer,
} from "@/lib/map-layers";
import { Button } from "@/components/ui/button";
import { DATASET_FILE_ACCEPT } from "@/lib/dataset-file";
import { placeSearchUrl, type SearchArea } from "@/lib/geographic-preference";

export interface SearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

const panelClass =
  "map-tool-panel pointer-events-auto rounded-xl border border-border bg-card/90 shadow-lg backdrop-blur";

export function SearchBox({
  onPick,
}: {
  onPick: (r: { lat: number; lng: number; label: string }) => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState<SearchArea>("canada");

  const [searchMessage, setSearchMessage] = useState("");
  const searchRequest = useRef<AbortController | null>(null);

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    const query = q.trim();
    if (!query) return;
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    setSearchMessage("");
    setResults([]);
    setBusy(true);
    try {
      const res = await fetch(placeSearchUrl(query, area), {
        signal: request.signal,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error();
      const matches = await res.json();
      if (!Array.isArray(matches)) throw new Error();
      if (request.signal.aborted) return;
      setResults(matches);
      if (!matches.length) setSearchMessage("No matching places.");
    } catch {
      if (!request.signal.aborted) setSearchMessage("Place search unavailable. Try again.");
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className={`${panelClass} w-full sm:w-80`}>
      <form onSubmit={runSearch} className="flex items-center gap-2 px-3 py-2">
        {busy ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search places or addresses…"
          aria-label="Search places or addresses"
          className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        {results.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => setResults([])}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Clear results"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </form>
      {searchMessage && (
        <p role="status" className="px-3 pb-2 text-xs">
          {searchMessage}
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
        <label htmlFor="map-search-area">Search area</label>
        <select
          id="map-search-area"
          value={area}
          onChange={(e) => {
            setArea(e.target.value === "world" ? "world" : "canada");
            setResults([]);
          }}
          className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1 text-foreground"
        >
          <option value="canada">Canada first</option>
          <option value="world">Worldwide</option>
        </select>
      </div>
      {results.length > 0 && (
        <ul className="max-h-64 overflow-auto border-t border-border">
          {results.map((r, i) => (
            <li key={i}>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => {
                  onPick({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name });
                  setResults([]);
                }}
                className="w-full px-3 py-2 text-left text-xs text-foreground hover:bg-accent"
              >
                {r.display_name}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LayerPanel({
  overlays,
  onToggle,
  onOpacity,
  onRemove,
  actions,
  onAddArc,
  onFilter,
  onAddUrl,
  onAddTile,
  onUploadFile,
  uploading,
}: {
  overlays: OverlayLayer[];
  onToggle: (id: string) => void;
  onOpacity: (id: string, opacity: number) => void;
  onRemove: (id: string) => void;
  actions: LayerActionsProps;
  onAddArc: (choices: ArcChoice[]) => void;
  onFilter: (id: string, filter: ArcFilter | null) => void;
  onAddUrl: (url: string, wmsLayers: string) => string | null;
  onAddTile: (id: string) => string | null;
  onUploadFile: (file: File) => void;
  uploading: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [url, setUrl] = useState("");
  const source = url.trim();
  const arc = !!itemId(source) || detectServiceType(source)?.startsWith("esri-");
  const [wmsLayers, setWmsLayers] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`${panelClass} map-layer-panel flex max-h-[55dvh] sm:max-h-[70vh] w-full sm:w-80 flex-col`}
    >
      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-foreground"
      >
        <Layers className="h-4 w-4" />
        Layers
        <span className="ml-auto text-xs font-normal text-muted-foreground">
          {overlays.filter((o) => o.visible).length} active
        </span>
      </Button>

      {open && (
        <div className="overflow-auto border-t border-border">
          <ul className="divide-y divide-border">
            {[...overlays].reverse().map((o) => (
              <li key={o.id} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => onToggle(o.id)}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label={o.visible ? "Hide layer" : "Show layer"}
                  >
                    {o.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </Button>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-foreground">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="truncate">{o.name}</span>
                  </span>
                  {!o.builtin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => onRemove(o.id)}
                      className="ml-auto text-muted-foreground hover:text-destructive"
                      aria-label="Remove layer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                {o.visible && (
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={o.opacity}
                    onChange={(e) => onOpacity(o.id, Number(e.target.value))}
                    className="mt-1.5 w-full accent-primary"
                    aria-label="Opacity"
                  />
                )}
                <LayerActions layer={o} overlays={overlays} actions={actions} />
                {o.type.startsWith("esri-") && (
                  <ArcTools key={o.url} layer={o} change={(filter) => onFilter(o.id, filter)} />
                )}
              </li>
            ))}
          </ul>

          <div className="space-y-2 border-t border-border px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              OpenStreetMap tile layers
            </p>
            <div className="flex flex-wrap gap-1.5">
              {OSM_TILE_OVERLAYS.map((t) => {
                const added = overlays.some((o) => o.id === t.id);
                return (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={t.id}
                    type="button"
                    title={t.description}
                    disabled={added}
                    onClick={() => setError(onAddTile(t.id))}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      added
                        ? "border-primary/60 bg-primary/15 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {added ? "✓ " : "+ "}
                    {t.name}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-border px-3 py-2.5">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              ArcGIS service, item or WMS
            </p>
            {!source && (
              <ArcSearch
                choose={(id) => {
                  setUrl(id);
                  setError(null);
                }}
              />
            )}
            <input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              aria-label="Service URL or ArcGIS item ID"
              placeholder="Service URL or ArcGIS item ID"
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
            />
            {!arc && url.toLowerCase().includes("wms") && (
              <input
                value={wmsLayers}
                onChange={(e) => setWmsLayers(e.target.value)}
                placeholder="WMS layer name(s)"
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
              />
            )}
            {arc && (
              <ArcPicker
                key={source}
                source={source}
                overlays={overlays}
                add={(choices) => {
                  onAddArc(choices);
                  setUrl("");
                }}
              />
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              {!arc && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => {
                    const err = onAddUrl(url.trim(), wmsLayers.trim());
                    setError(err);
                    if (!err) {
                      setUrl("");
                      setWmsLayers("");
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="h-3.5 w-3.5" /> Add layer
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-input px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload dataset
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept={DATASET_FILE_ACCEPT}
                aria-label="Upload GeoJSON, CSV, KML or shapefile ZIP"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadFile(f);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BasemapSwitcher({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = BASEMAPS.find((b) => b.id === value) ?? BASEMAPS[0];
  if (!current) return null;

  return (
    <div className={`${panelClass} relative`}>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-foreground"
      >
        <MapIcon className="h-4 w-4" />
        <span className="max-w-36 truncate text-xs">{current.name}</span>
      </Button>
      {open && (
        <ul className="map-basemap-options absolute left-0 bottom-full mb-2 max-h-[min(24rem,60dvh)] w-56 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
          {BASEMAPS.map((b) => (
            <li key={b.id}>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => {
                  onChange(b.id);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs hover:bg-accent ${
                  b.id === value ? "font-semibold text-foreground" : "text-muted-foreground"
                }`}
              >
                {b.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AddLayerHelper({ url }: { url: string }) {
  const type = detectServiceType(url);
  return <span className="hidden">{type}</span>;
}
