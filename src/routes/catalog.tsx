import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy, Database, Plus, Search } from "lucide-react";

import {
  CATALOG_CATEGORIES,
  DATASET_CATALOG,
  loadCatalogSelection,
  saveCatalogSelection,
} from "@/lib/dataset-catalog";

export const Route = createFileRoute("/catalog")({
  head: () => ({
    meta: [
      { title: "Public GIS Dataset Catalog — Add Layers by Name" },
      {
        name: "description",
        content:
          "Browse curated public GIS datasets from Esri, USGS, NOAA, EPA and NIFC. Add ArcGIS and WMS layers to the map by name — no URLs to paste.",
      },
      { property: "og:title", content: "Public GIS Dataset Catalog — Add Layers by Name" },
      {
        property: "og:description",
        content:
          "Curated ArcGIS FeatureServer, MapServer and WMS datasets you can add to the map viewer with one click.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/catalog" }],
  }),
  component: CatalogPage,
});

const TYPE_LABEL: Record<string, string> = {
  "esri-feature": "ArcGIS FeatureServer",
  "esri-dynamic": "ArcGIS MapServer",
  wms: "WMS",
  geojson: "GeoJSON",
};

function CatalogPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [selected, setSelected] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    setSelected(loadCatalogSelection());
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DATASET_CATALOG.filter((d) => {
      if (category !== "All" && d.category !== category) return false;
      if (!q) return true;
      return `${d.name} ${d.provider} ${d.description} ${d.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [query, category]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id];
      saveCatalogSelection(next);
      return next;
    });
  }

  async function copyUrl(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to map
        </Link>

        <header className="mt-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Database className="h-6 w-6 text-primary" />
            Dataset catalog
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Curated public GIS services from Esri Living Atlas, USGS, NOAA, EPA and NIFC. Add
            any dataset by name — selections are remembered and load on the map.
          </p>
        </header>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search datasets, providers, topics…"
              aria-label="Search datasets"
              className="w-full rounded-lg border border-border bg-card py-2 pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["All", ...CATALOG_CATEGORIES].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  category === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {selected.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              {selected.length} dataset{selected.length === 1 ? "" : "s"} queued for the map
            </span>
            <Link to="/" className="font-semibold text-primary hover:underline">
              Open map →
            </Link>
          </div>
        )}

        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {results.map((d) => {
            const added = selected.includes(d.id);
            return (
              <li
                key={d.id}
                className="flex flex-col rounded-xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">{d.name}</h2>
                    <p className="text-[11px] text-muted-foreground">
                      {d.provider} · {d.category}
                    </p>
                  </div>
                  <span
                    className="mt-1 h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: d.color }}
                    aria-hidden
                  />
                </div>

                <p className="mt-2 text-xs text-muted-foreground">{d.description}</p>

                <div className="mt-3 flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {TYPE_LABEL[d.type] ?? d.type}
                  </span>
                </div>

                <code className="mt-2 block truncate rounded bg-muted/60 px-2 py-1 text-[10px] text-muted-foreground">
                  {d.url}
                </code>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggle(d.id)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      added
                        ? "border border-primary/60 bg-primary/15 text-primary"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}
                  >
                    {added ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Added to map
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Add to map
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyUrl(d.id, d.url)}
                    aria-label={`Copy service URL for ${d.name}`}
                    className="inline-flex items-center justify-center rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {copied === d.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        {results.length === 0 && (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            No datasets match “{query}”.
          </p>
        )}
      </div>
    </div>
  );
}
