import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import type { OverlayLayer, OverlayType } from "@/lib/map-layers";

export interface CatalogDataset {
  id: string;
  name: string;
  provider: string;
  category: string;
  description: string;
  type: OverlayType;
  url: string;
  wmsLayers: string | null;
  color: string;
}

const datasetInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  url: z.string().trim().url("Enter a valid URL"),
  category: z.string().trim().min(1).max(60).default("Other"),
  provider: z.string().trim().max(80).default("Custom"),
  description: z.string().trim().max(400).default(""),
  type: z.enum(["esri-feature", "esri-dynamic", "wms", "geojson", "tile"]),
  wmsLayers: z.string().trim().max(200).nullable().default(null),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #38bdf8")
    .default("#38bdf8"),
});

type Row = {
  id: string;
  name: string;
  provider: string;
  category: string;
  description: string;
  type: string;
  url: string;
  wms_layers: string | null;
  color: string;
};

function toDataset(row: Row): CatalogDataset {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    category: row.category,
    description: row.description,
    type: row.type as OverlayType,
    url: row.url,
    wmsLayers: row.wms_layers,
    color: row.color,
  };
}

const SELECT_COLS = "id,name,provider,category,description,type,url,wms_layers,color";

/** Catalog read: signed-in users only (RLS); visitors get an empty list. */
export const listCatalogDatasets = createServerFn({ method: "GET" }).handler(
  async (): Promise<CatalogDataset[]> => {
    const authHeader = getRequest()?.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (token.split(".").length !== 3) return [];
    const supabase = createClient<Database>(
      process.env["SUPABASE_URL"]!,
      process.env["SUPABASE_PUBLISHABLE_KEY"]!,
      {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const { data, error } = await supabase
      .from("catalog_datasets")
      .select(SELECT_COLS)
      .order("category", { ascending: true })
      .order("name", { ascending: true });
    if (error) {
      console.error("listCatalogDatasets failed:", error.message);
      return [];
    }
    return ((data ?? []) as Row[]).map(toDataset);
  },
);

export const createCatalogDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => datasetInput.parse(data))
  .handler(async ({ data, context }): Promise<CatalogDataset> => {
    const { data: row, error } = await context.supabase
      .from("catalog_datasets")
      .insert({
        name: data.name,
        provider: data.provider,
        category: data.category,
        description: data.description,
        type: data.type,
        url: data.url,
        wms_layers: data.wmsLayers,
        color: data.color,
      })
      .select(SELECT_COLS)
      .single();
    if (error) throw new Error(error.message);
    return toDataset(row as Row);
  });

export const updateCatalogDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    datasetInput.extend({ id: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }): Promise<CatalogDataset> => {
    const { data: row, error } = await context.supabase
      .from("catalog_datasets")
      .update({
        name: data.name,
        provider: data.provider,
        category: data.category,
        description: data.description,
        type: data.type,
        url: data.url,
        wms_layers: data.wmsLayers,
        color: data.color,
      })
      .eq("id", data.id)
      .select(SELECT_COLS)
      .single();
    if (error) throw new Error(error.message);
    return toDataset(row as Row);
  });

export const deleteCatalogDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("catalog_datasets")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Turn a catalog record into a map overlay definition. */
export function catalogToOverlay(dataset: CatalogDataset): OverlayLayer {
  const layer: OverlayLayer = {
    id: dataset.id,
    name: dataset.name,
    type: dataset.type,
    url: dataset.url,
    visible: true,
    opacity: dataset.type === "tile" ? 0.75 : 0.85,
    color: dataset.color,
  };
  if (dataset.wmsLayers) layer.wmsLayers = dataset.wmsLayers;
  return layer;
}
