import { importDeviceFile } from "@/lib/device-import";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWebMCP } from "use-webmcp-tool";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAdminSetup } from "@/hooks/useAdminSetup";
import { AdminSetup } from "@/components/AdminSetup";
import { Button } from "@/components/ui/button";
import { DATASET_FILE_ACCEPT, datasetFileName } from "@/lib/dataset-file";
import { removeCatalogFile, uploadCatalogFile } from "@/lib/catalog-files";
import { loadCatalogSelection, saveCatalogSelection } from "@/lib/dataset-catalog";
import {
  createCatalogDataset,
  deleteCatalogDataset,
  listCatalogDatasets,
  updateCatalogDataset,
  type CatalogDataset,
} from "@/lib/catalog.functions";
import type { OverlayType } from "@/lib/map-layers";
import { canadaFirstDatasets } from "@/lib/geographic-preference";

export const Route = createFileRoute("/catalog")({
  head: () => ({
    meta: [
      { title: "Canadian GIS Dataset Catalog — Maps, Water & Weather" },
      {
        name: "description",
        content:
          "Browse Canadian GIS datasets from Natural Resources Canada and Environment and Climate Change Canada, alongside worldwide ArcGIS, WMS and GeoJSON layers.",
      },
      { property: "og:title", content: "Canadian GIS Dataset Catalog — Maps, Water & Weather" },
      {
        property: "og:description",
        content:
          "Canadian topography, boundaries, lakes, rivers, roads and weather radar, with worldwide GIS datasets also available.",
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
  tile: "Raster tiles (XYZ)",
};

const TYPES: OverlayType[] = ["esri-feature", "esri-dynamic", "wms", "geojson", "tile"];

interface FormState {
  source: "device" | "url";
  file: { name: string; json: string } | null;
  id?: string;
  name: string;
  url: string;
  category: string;
  provider: string;
  description: string;
  type: OverlayType;
  wmsLayers: string;
  color: string;
}

const EMPTY_FORM: FormState = {
  source: "device",
  file: null,
  name: "",
  url: "",
  category: "Other",
  provider: "Custom",
  description: "",
  type: "esri-feature",
  wmsLayers: "",
  color: "#38bdf8",
};

function CatalogPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [selected, setSelected] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [cleanupWarning, setCleanupWarning] = useState(false);
  async function cleanFile(url?: string) {
    if (!url) return;
    try {
      await removeCatalogFile(url);
    } catch {
      setCleanupWarning(true);
    }
  }
  const [formError, setFormError] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const adminSetup = useAdminSetup(signedIn);
  const isAdmin = signedIn && adminSetup.data === "admin";

  const list = useServerFn(listCatalogDatasets);
  const create = useServerFn(createCatalogDataset);
  const update = useServerFn(updateCatalogDataset);
  const remove = useServerFn(deleteCatalogDataset);

  const {
    data: datasets = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["catalog-datasets"],
    queryFn: () => list(),
  });

  useEffect(() => {
    setSelected(loadCatalogSelection());
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      queryClient.removeQueries({ queryKey: ["admin-setup"] });
      setForm(null);
      setSignedIn(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  const categories = useMemo(
    () => Array.from(new Set(datasets.map((d) => d.category))).sort(),
    [datasets],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return canadaFirstDatasets(datasets).filter((d) => {
      if (category !== "All" && d.category !== category) return false;
      if (!q) return true;
      return `${d.name} ${d.provider} ${d.description} ${d.category}`.toLowerCase().includes(q);
    });
  }, [datasets, query, category]);

  function filterCatalog(search: string, nextCategory: string) {
    if (typeof search !== "string") throw new Error("Search must be text.");
    if (typeof nextCategory !== "string" || !["All", ...categories].includes(nextCategory))
      throw new Error("Unknown category; use a category from read_catalog_view.");
    setQuery(search);
    setCategory(nextCategory);
  }
  useWebMCP({
    name: "read_catalog_view",
    description:
      "Read datasets currently shown in the catalog and available filter categories, respecting the current search and category.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: () =>
      runWebMCPTool("read_catalog_view", () =>
        isLoading
          ? "Catalog is loading."
          : `Categories: ${["All", ...categories].join("; ")}.\n${
              results.length
                ? results
                    .slice(0, 100)
                    .map((d) => `${d.id}: ${d.name} (${d.category}) — ${d.url}`)
                    .join("\n")
                : "No datasets match the current filters."
            }`,
      ),
  });
  useWebMCP({
    name: "filter_catalog_view",
    description:
      "Change the catalog's search and category filter using a category returned by read_catalog_view.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Search text; an empty string clears the search." },
        category: { type: "string", description: "Exact category name, or All." },
      },
      required: ["search", "category"],
      additionalProperties: false,
    },
    execute: ({ search, category: nextCategory }: { search: string; category: string }) =>
      runWebMCPTool("filter_catalog_view", () => {
        if (isLoading) throw new Error("Catalog is still loading.");
        filterCatalog(search, nextCategory);
        return "Catalog filters updated.";
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async (f: FormState) => {
      if (f.source === "device" && !f.file) throw new Error("Choose a dataset from your device.");
      const uploadedUrl =
        f.source === "device" && f.file ? await uploadCatalogFile(f.file.json) : null;
      const payload = {
        name: f.name,
        url: uploadedUrl ?? f.url,
        category: f.category || "Other",
        provider: f.provider || "Custom",
        description: f.description,
        type: uploadedUrl ? ("geojson" as const) : f.type,
        wmsLayers: f.wmsLayers ? f.wmsLayers : null,
        color: f.color,
      };
      try {
        return f.id
          ? await update({ data: { ...payload, id: f.id } })
          : await create({ data: payload });
      } catch (error) {
        if (uploadedUrl) await cleanFile(uploadedUrl);
        throw error;
      }
    },
    onSuccess: (saved, input) => {
      const old = datasets.find((d) => d.id === input.id);
      if (old && old.url !== saved.url) void cleanFile(old.url);
      queryClient.invalidateQueries({ queryKey: ["catalog-datasets"] });
      setForm(null);
      setFormError(null);
    },
    onError: (err: unknown) =>
      setFormError(err instanceof Error ? err.message : "Could not save the dataset."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => remove({ data: { id } }),
    onSuccess: (_d, id) => {
      void cleanFile(datasets.find((d) => d.id === id)?.url);
      queryClient.invalidateQueries({ queryKey: ["catalog-datasets"] });
      setSelected((prev) => {
        const next = prev.filter((v) => v !== id);
        saveCatalogSelection(next);
        return next;
      });
    },
  });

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

  function editDataset(d: CatalogDataset) {
    setFormError(null);
    setForm({
      source: "url",
      file: null,
      id: d.id,
      name: d.name,
      url: d.url,
      category: d.category,
      provider: d.provider,
      description: d.description,
      type: d.type,
      wmsLayers: d.wmsLayers ?? "",
      color: d.color,
    });
  }

  async function chooseDeviceFile(file: File) {
    setReadingFile(true);
    setFormError(null);
    try {
      const json = await importDeviceFile(file, true);
      setForm((current) =>
        current
          ? {
              ...current,
              source: "device",
              file: { name: file.name, json },
              name: current.name || datasetFileName(file.name),
              type: "geojson",
              wmsLayers: "",
            }
          : null,
      );
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not read that dataset.");
    } finally {
      setReadingFile(false);
    }
  }

  return (
    <div className="dark min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-5 sm:py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to map
        </Link>

        <header className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
              <Database className="h-6 w-6 shrink-0 text-primary" />
              Dataset catalog
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              Canadian topography, water, transport and weather from NRCan and ECCC, alongside
              worldwide open data.
            </p>
          </div>
          {signedIn ? (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setForm({ ...EMPTY_FORM });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="h-3.5 w-3.5" /> New dataset
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={signOut}
                className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Sign out
              </Button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-primary hover:underline"
            >
              Sign in to manage
            </Link>
          )}
        </header>

        {signedIn && <AdminSetup status={adminSetup.data} />}
        {signedIn && adminSetup.isError && (
          <div className="mt-4 flex items-center gap-2 text-sm text-destructive" role="alert">
            {adminSetup.error.message}
            <Button variant="outline" size="sm" onClick={() => adminSetup.refetch()}>
              Retry
            </Button>
          </div>
        )}

        {isAdmin && form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(form);
            }}
            className="catalog-form mt-5 grid min-w-0 gap-2.5 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
          >
            <div className="flex items-center justify-between sm:col-span-2">
              <h2 className="text-sm font-semibold">{form.id ? "Edit dataset" : "Add dataset"}</h2>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => setForm(null)}
                aria-label="Close form"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Name"
              aria-label="Dataset name"
              className="rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
            />
            <input
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Category"
              aria-label="Category"
              list="catalog-categories"
              className="rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
            />
            <datalist id="catalog-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <div
              className="flex gap-1 rounded-md border border-input p-1 sm:col-span-2"
              role="group"
              aria-label="Dataset source"
            >
              <Button
                type="button"
                size="sm"
                variant={form.source === "device" ? "secondary" : "ghost"}
                aria-pressed={form.source === "device"}
                disabled={readingFile || saveMutation.isPending}
                onClick={() => setForm({ ...form, source: "device" })}
                className="min-w-0 flex-1"
              >
                <FolderOpen /> Device file
              </Button>
              <Button
                type="button"
                size="sm"
                variant={form.source === "url" ? "secondary" : "ghost"}
                aria-pressed={form.source === "url"}
                disabled={readingFile || saveMutation.isPending}
                onClick={() => setForm({ ...form, source: "url" })}
                className="min-w-0 flex-1"
              >
                Service URL
              </Button>
            </div>
            {form.source === "device" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={readingFile || saveMutation.isPending}
                  onClick={() => fileInput.current?.click()}
                  aria-label="Choose dataset from device"
                  className="h-auto min-h-10 w-full min-w-0 justify-start whitespace-normal px-2.5 py-2 text-left sm:col-span-2"
                >
                  {readingFile ? <Loader2 className="animate-spin" /> : <FolderOpen />}
                  <span className="min-w-0 break-all text-muted-foreground">
                    {readingFile
                      ? "Reading dataset…"
                      : (form.file?.name ?? "Choose GeoJSON / CSV / KML / Shapefile ZIP…")}
                  </span>
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={DATASET_FILE_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void chooseDeviceFile(file);
                  }}
                />
                {form.file && (
                  <label className="flex items-start gap-2 text-xs text-muted-foreground sm:col-span-2">
                    <input
                      key={form.file.json}
                      type="checkbox"
                      required
                      className="mt-0.5 accent-primary"
                    />
                    Make this dataset publicly available in the catalog.
                  </label>
                )}
              </>
            ) : (
              <input
                required
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://…/FeatureServer/0"
                aria-label="Service URL"
                className="sm:col-span-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
              />
            )}
            {form.source === "url" && (
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as OverlayType })}
                aria-label="Layer type"
                className="rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            )}
            <input
              value={form.provider}
              onChange={(e) => setForm({ ...form, provider: e.target.value })}
              placeholder="Provider"
              aria-label="Provider"
              className="rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
            />
            {form.source === "url" && form.type === "wms" && (
              <input
                value={form.wmsLayers}
                onChange={(e) => setForm({ ...form, wmsLayers: e.target.value })}
                placeholder="WMS layer name(s)"
                aria-label="WMS layers"
                className="sm:col-span-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
              />
            )}
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Short description"
              aria-label="Description"
              className="sm:col-span-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="dataset-color" className="text-xs text-muted-foreground">
                Colour
              </label>
              <input
                id="dataset-color"
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="h-8 w-12 rounded border border-input bg-background"
              />
            </div>
            {formError && <p className="text-xs text-destructive sm:col-span-2">{formError}</p>}
            <div className="sm:col-span-2">
              <Button
                variant="ghost"
                size="sm"
                type="submit"
                disabled={
                  saveMutation.isPending || readingFile || (form.source === "device" && !form.file)
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {form.id ? "Save changes" : "Add dataset"}
              </Button>
            </div>
          </form>
        )}

        <div className="mt-6 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => filterCatalog(e.target.value, category)}
              placeholder="Search datasets, providers, topics…"
              aria-label="Search datasets"
              className="w-full rounded-lg border border-border bg-card py-2 pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["All", ...categories].map((c) => (
              <Button
                variant="ghost"
                size="sm"
                key={c}
                type="button"
                onClick={() => filterCatalog(query, c)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  category === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {c}
              </Button>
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

        {cleanupWarning && (
          <p role="alert">
            File cleanup could not be verified. Check catalog storage before retrying.
          </p>
        )}
        {deleteMutation.isError && (
          <p role="alert">Could not delete the dataset. Please try again.</p>
        )}
        {isLoading && (
          <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading catalog…
          </p>
        )}

        <ul className="mt-5 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {results.map((d) => {
            const added = selected.includes(d.id);
            return (
              <li
                key={d.id}
                className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 break-words">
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

                {d.description && (
                  <p className="mt-2 text-xs text-muted-foreground">{d.description}</p>
                )}

                <div className="mt-3 flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {TYPE_LABEL[d.type] ?? d.type}
                  </span>
                </div>

                <code className="mt-2 block truncate rounded bg-muted/60 px-2 py-1 text-[10px] text-muted-foreground">
                  {d.url}
                </code>

                <div className="mt-3 flex min-w-0 flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => toggle(d.id)}
                    className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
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
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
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
                  </Button>
                  {isAdmin && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => editDataset(d)}
                        aria-label={`Edit ${d.name}`}
                        className="inline-flex items-center justify-center rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => {
                          if (window.confirm("Delete this dataset from the public catalog?"))
                            deleteMutation.mutate(d.id);
                        }}
                        aria-label={`Delete ${d.name}`}
                        className="inline-flex items-center justify-center rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {isError && (
          <div role="alert">
            Catalog unavailable.{" "}
            <button className="underline" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        )}
        {!isError && !isLoading && results.length === 0 && (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            No datasets match your filters.
          </p>
        )}
      </div>
    </div>
  );
}
