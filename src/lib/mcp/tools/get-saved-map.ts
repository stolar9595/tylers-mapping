import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

const summary = z.object({
  basemapId: z.string(),
  overlays: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      visible: z.boolean(),
      opacity: z.number(),
    }),
  ),
  drawings: z.array(z.unknown()),
  view: z.object({ lat: z.number(), lng: z.number(), zoom: z.number() }).nullable(),
});
export default defineTool({
  name: "get_saved_map",
  title: "Inspect my saved map",
  description:
    "Read a saved map's basemap, layer settings, drawing count and view; does not expose uploaded feature data or change the map.",
  inputSchema: { id: z.string().uuid().describe("A map ID returned by list_saved_maps.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    const userId = ctx.getUserId();
    if (!userId) throw new ToolError("Sign in to view your saved maps.");
    const { data, error } = await supabaseForUser(ctx)
      .from("map_sessions")
      .select("id,name,state,is_public,updated_at")
      .eq("id", id)
      .eq("user_id", userId)
      .abortSignal(ctx.signal)
      .maybeSingle();
    if (error) throw new ToolError("Could not load this map. Try again.");
    if (!data) throw new ToolError("That map was not found in your account.");
    const parsed = summary.safeParse(data.state);
    if (!parsed.success) throw new ToolError("This map's saved settings could not be read.");
    const state = parsed.data;
    const map = {
      id: data.id,
      name: data.name,
      isPublic: data.is_public,
      updatedAt: data.updated_at,
      basemapId: state.basemapId,
      layers: state.overlays.slice(0, 100).map((l) => ({
        id: l.id,
        name: l.name,
        type: l.type,
        visible: l.visible,
        opacity: l.opacity,
      })),
      layerCount: state.overlays.length,
      drawingCount: state.drawings.length,
      view: state.view ? { lat: state.view.lat, lng: state.view.lng, zoom: state.view.zoom } : null,
    };
    return {
      content: [
        {
          type: "text",
          text: `${map.name}: ${map.layerCount} layers, ${map.drawingCount} drawings; basemap ${map.basemapId}.`,
        },
      ],
      structuredContent: { map },
    };
  },
});
