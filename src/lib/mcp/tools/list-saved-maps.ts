import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_saved_maps",
  title: "List my saved maps",
  description: "List up to 100 of the signed-in user's saved maps, most recently updated first.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const userId = ctx.getUserId();
    if (!userId) throw new ToolError("Sign in to view your saved maps.");
    const { data, error } = await supabaseForUser(ctx)
      .from("map_sessions")
      .select("id,name,is_public,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(100)
      .abortSignal(ctx.signal);
    if (error) throw new ToolError("Could not load your saved maps. Try again.");
    const maps = (data ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      isPublic: m.is_public,
      updatedAt: m.updated_at,
    }));
    return {
      content: [
        {
          type: "text",
          text: maps.length
            ? maps
                .map((m) => `${m.id}: ${m.name} (${m.isPublic ? "shared" : "private"})`)
                .join("\n")
            : "You have no saved maps.",
        },
      ],
      structuredContent: { maps },
    };
  },
});
