import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListTree, X } from "lucide-react";
import { servicePath } from "@/lib/arcgis";
import type { OverlayLayer } from "@/lib/map-layers";
import { DRAWING_COLOR, type Drawing } from "@/lib/measure";

function Swatch({ color, fill = 0.25 }: { color: string; fill?: number }) {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden className="shrink-0">
      <rect
        x="1.5"
        y="1.5"
        width="19"
        height="13"
        rx="2"
        fill={color}
        fillOpacity={fill}
        stroke={color}
        strokeWidth="2"
      />
    </svg>
  );
}

function DrawingSymbol({ drawing }: { drawing: Drawing }) {
  const color = drawing.color ?? DRAWING_COLOR;
  if (drawing.kind === "area") return <Swatch color={color} fill={0.2} />;
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden className="shrink-0">
      {drawing.kind === "note" ? (
        <circle cx="11" cy="8" r="5" fill={color} />
      ) : (
        <path d="M2 12 L9 4 L14 10 L20 4" fill="none" stroke={color} strokeWidth="2.5" />
      )}
    </svg>
  );
}

interface ArcLegend {
  layers?: {
    layerId: number;
    layerName: string;
    legend?: { label: string; imageData: string; contentType: string }[];
  }[];
}

/** Symbols published by an ArcGIS map service for the layer on the map. */
function ArcSymbols({ layer }: { layer: OverlayLayer }) {
  const path = layer.url ? servicePath(layer.url) : null;
  const { data } = useQuery({
    queryKey: ["arcgis-legend", path?.root],
    enabled: !!path,
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }): Promise<ArcLegend> => {
      const response = await fetch(`${path!.root}/legend?f=json`, { signal });
      if (!response.ok) throw new Error("No legend");
      return (await response.json()) as ArcLegend;
    },
  });
  const layers = (data?.layers ?? []).filter((l) => path?.id == null || l.layerId === path.id);
  const items = layers.flatMap((l) =>
    (l.legend ?? []).map((item) => ({ ...item, label: item.label || l.layerName })),
  );
  if (!items.length) return null;
  return (
    <ul className="mt-1 grid gap-0.5 pl-1">
      {items.slice(0, 14).map((item, index) => (
        <li key={index} className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <img
            alt=""
            className="h-4 w-4 shrink-0 rounded-sm bg-white object-contain"
            src={`data:${item.contentType};base64,${item.imageData}`}
          />
          <span className="min-w-0 break-words">{item.label}</span>
        </li>
      ))}
      {items.length > 14 && (
        <li className="text-muted-foreground">+ {items.length - 14} more symbols</li>
      )}
    </ul>
  );
}

/** Legend picture a WMS server draws for its own layer. */
function WmsSymbols({ layer }: { layer: OverlayLayer }) {
  const [failed, setFailed] = useState(false);
  if (failed || !layer.url || !layer.wmsLayers) return null;
  const url = new URL(layer.url);
  const version = url.searchParams.get("version") ?? "1.1.1";
  for (const [key, value] of Object.entries({
    service: "WMS",
    request: "GetLegendGraphic",
    format: "image/png",
    version,
    sld_version: "1.1.0",
    layer: layer.wmsLayers.split(",")[0] ?? "",
  }))
    url.searchParams.set(key, value);
  return (
    <img
      alt={`Legend for ${layer.name}`}
      src={url.toString()}
      onError={() => setFailed(true)}
      className="mt-1 max-h-64 max-w-full rounded-sm bg-white object-contain object-left p-0.5"
    />
  );
}

export function Legend({
  overlays,
  drawings,
  className = "",
}: {
  overlays: OverlayLayer[];
  drawings: Drawing[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Saved order is bottom first; the legend reads top first, like the layer list.
  const shown = overlays.filter((o) => o.visible).reverse();
  const named = drawings.filter((d) => d.label);
  return (
    <div className={`map-legend pointer-events-auto text-xs text-foreground ${className}`}>
      {open && (
        <section
          aria-label="Map legend"
          className="mb-2 max-h-[50dvh] w-[min(16rem,calc(100vw-5rem))] overflow-auto rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur"
        >
          <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center">
            <h2 className="text-sm font-semibold">Legend</h2>
            <button
              type="button"
              aria-label="Close legend"
              className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {shown.length + named.length === 0 && (
            <p className="text-muted-foreground">No layers are showing on the map.</p>
          )}
          <ul className="grid gap-2">
            {shown.map((o) => {
              const vector = o.type === "geojson" || o.type === "esri-feature";
              return (
                <li key={o.id}>
                  <div className="flex min-w-0 items-center gap-2">
                    {vector ? (
                      <Swatch color={o.color} fill={o.fillOpacity ?? 0.25} />
                    ) : (
                      <span
                        aria-hidden
                        className="h-4 w-[22px] shrink-0 rounded-sm border border-border bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:8px_8px]"
                      />
                    )}
                    <span className="min-w-0 break-words font-medium">{o.name}</span>
                  </div>
                  {o.type === "esri-dynamic" && <ArcSymbols layer={o} />}
                  {o.type === "wms" && <WmsSymbols layer={o} />}
                </li>
              );
            })}
          </ul>
          {named.length > 0 && (
            <>
              <h3 className="mt-3 mb-1 font-semibold text-muted-foreground">Drawings</h3>
              <ul className="grid gap-1">
                {named.slice(0, 30).map((d) => (
                  <li key={d.id} className="flex min-w-0 items-center gap-2">
                    <DrawingSymbol drawing={d} />
                    <span className="min-w-0 break-words">{d.label}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="ml-auto flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-card/95 px-3 font-semibold shadow-lg backdrop-blur hover:bg-accent"
      >
        <ListTree className="h-4 w-4" /> Legend
      </button>
    </div>
  );
}
