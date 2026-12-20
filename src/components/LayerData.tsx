import { inside } from "@/lib/field";
import type { Drawing } from "@/lib/measure";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Feature, FeatureCollection } from "geojson";
import { servicePath, whereClause } from "@/lib/arcgis";
import { fetchMapGeoJSON } from "@/lib/catalog-files";
import { features, boundsOf, type Bounds } from "@/lib/gis";
import { exportData } from "@/lib/exports";
import type { OverlayLayer } from "@/lib/map-layers";

async function loadRows(layer: OverlayLayer, signal: AbortSignal) {
  if (layer.geojson) return features(layer.geojson);
  if (!layer.url) throw new Error("Layer has no data source.");
  if (layer.type === "geojson") return features(await fetchMapGeoJSON(layer.url, signal));
  const path = servicePath(layer.url);
  if (path?.id == null)
    throw new Error("Select a numbered ArcGIS sublayer to inspect its records.");
  const params = new URLSearchParams({
    f: "geojson",
    outSR: "4326",
    outFields: "*",
    returnGeometry: "true",
    resultRecordCount: "500",
    where: layer.arcFilter ? whereClause(layer.arcFilter) : "1=1",
  });
  const response = await fetch(path.root + "/" + path.id + "/query?" + params, { signal });
  const data = await response.json();
  if (!response.ok || data?.type !== "FeatureCollection" || !Array.isArray(data.features))
    throw new Error("This layer did not provide queryable GeoJSON records.");
  return (data as FeatureCollection).features;
}

function display(v: unknown) {
  return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
}

export function LayerData({
  drawings,
  layer,
  zoom,
}: {
  drawings: Drawing[];
  layer: OverlayLayer;
  zoom: (bounds: Bounds) => void;
}) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["layer-rows", layer.id, layer.url, layer.arcFilter],
    queryFn: ({ signal }) => loadRows(layer, signal),
    enabled: !layer.geojson,
    retry: false,
    gcTime: 0,
  });
  const rows = useMemo(
    () => (layer.geojson ? features(layer.geojson) : (data ?? [])),
    [layer.geojson, data],
  );
  const [area, setArea] = useState("");
  const areas = drawings.filter((d) => d.kind === "area");
  const ring = areas.find((d) => d.id === area)?.points;
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ field: string; direction: number } | null>(null);
  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    const selection = ring
      ? rows.filter((f) => {
          if (f.geometry?.type !== "Point") return false;
          const [lng, lat] = f.geometry.coordinates;
          return lat !== undefined && lng !== undefined && inside([lat, lng], ring);
        })
      : rows;
    const found = q
      ? selection.filter((f) =>
          Object.values(f.properties ?? {}).some((v) => display(v).toLowerCase().includes(q)),
        )
      : selection;
    if (!sort) return found;
    const collator = new Intl.Collator(undefined, { numeric: true });
    return [...found].sort(
      (a, b) =>
        sort.direction *
        collator.compare(display(a.properties?.[sort.field]), display(b.properties?.[sort.field])),
    );
  }, [rows, query, sort, ring]);
  const [error, setError] = useState("");
  const columns = useMemo(
    () => Array.from(new Set(rows.flatMap((f) => Object.keys(f.properties ?? {})))),
    [rows],
  );
  const limit = 25;
  function locate(selection: Feature[]) {
    const bounds = boundsOf(selection);
    if (bounds) zoom(bounds);
    else setError("No geographic coordinates in this selection.");
  }
  if (isLoading) return <p role="status">Loading records…</p>;
  if (isError)
    return (
      <p role="alert">
        Records unavailable. The service must support GeoJSON queries.{" "}
        <button onClick={() => void refetch()}>Retry</button>
      </p>
    );
  return (
    <>
      {areas.length > 0 && (
        <select
          aria-label="Spatial filter"
          value={area}
          onChange={(e) => {
            setArea(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All records</option>
          {areas.map((d, i) => (
            <option key={d.id} value={d.id}>
              Points within drawn area {i + 1}
            </option>
          ))}
        </select>
      )}
      {layer.type !== "geojson" && (
        <p>
          ArcGIS preview includes up to 500 records, subject to service limits. Search, zoom and
          export apply to this preview.
        </p>
      )}
      <input
        aria-label="Search attributes"
        placeholder="Search attributes"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(0);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <strong>{results.length} matching records</strong>
        <button disabled={!results.length} onClick={() => locate(results)}>
          Zoom to results
        </button>
        {[false, true].map((kml) => (
          <button
            key={String(kml)}
            disabled={!results.length}
            onClick={() =>
              void exportData(
                { type: "FeatureCollection", features: results },
                layer.name,
                kml,
              ).catch(() => setError("Could not export these records."))
            }
          >
            {kml ? "KML" : "GeoJSON"}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="max-h-[45dvh] overflow-auto rounded-lg border">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-card">
            <tr>
              <th className="p-2">Feature</th>
              {columns.map((field) => (
                <th key={field}>
                  <button
                    onClick={() => {
                      setPage(0);
                      setSort({ field, direction: sort?.field === field ? -sort.direction : 1 });
                    }}
                  >
                    {field} {sort?.field === field ? (sort.direction === 1 ? "↑" : "↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.slice(page * limit, (page + 1) * limit).map((row, i) => (
              <tr key={i} className="border-t">
                <td className="p-1">
                  <button onClick={() => locate([row])}>
                    {row.geometry?.type ?? "Empty"} {page * limit + i + 1}
                  </button>
                </td>
                {columns.map((c) => (
                  <td className="min-w-24 max-w-72 break-words p-2" key={c}>
                    {display(row.properties?.[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.length > limit && (
        <div className="flex items-center gap-3">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          {page + 1} / {Math.ceil(results.length / limit)}
          <button disabled={(page + 1) * limit >= results.length} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
