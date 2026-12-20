import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_datasets",
  title: "Browse GIS datasets",
  description:
    "List public GIS dataset names, categories and service URLs, optionally filtered by category.",
  inputSchema: {
    category: z
      .string()
      .max(60)
      .optional()
      .describe("Exact category to filter by; omit for all categories."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ category }, ctx) => {
    const client = supabaseForUser(ctx);
    let query = client
      .from("catalog_datasets")
      .select("id,name,provider,category,description,type,url,wms_layers")
      .order("name")
      .limit(100);
    if (category !== undefined) query = query.eq("category", category);
    const { data, error } = await query.abortSignal(ctx.signal);
    if (error) throw new ToolError("Could not load the dataset catalog. Try again.");
    const datasets = (data ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      provider: d.provider,
      category: d.category,
      description: d.description,
      type: d.type,
      url: d.url,
      wmsLayers: d.wms_layers,
    }));
    return {
      content: [
        {
          type: "text",
          text: datasets.length
            ? datasets.map((d) => `${d.id}: ${d.name} (${d.category}) — ${d.url}`).join("\n")
            : "No datasets match this category.",
        },
      ],
      structuredContent: { datasets },
    };
  },
});
