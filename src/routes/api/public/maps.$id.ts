import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { ApiCollection, ApiMap, ApiMapName, ApiMapState } from "@/lib/api-schemas/map";
import { apiDelete, apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";

import { checkedState, toApiMap } from "./maps";

const Id = z.object({ id: z.uuid() });

export const Route = createFileRoute("/api/public/maps/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMap",
        input: Id,
        output: ApiMap,
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("map_sessions")
            .select("id, name, collection, updated_at, state")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Map not found");
          return toApiMap(data);
        },
      }),
      apiPut({
        name: "updateMap",
        input: Id.extend({
          name: ApiMapName.optional(),
          collection: ApiCollection.optional(),
          state: ApiMapState.optional(),
        }),
        output: ApiMap,
        handler: async ({ input, supabase, userId }) => {
          const { data: before, error: readError } = await supabase
            .from("map_sessions")
            .select("state")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (readError) throw readError;
          if (!before) throw apiError(404, "Map not found");
          const { data, error } = await supabase
            .from("map_sessions")
            .update({
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.collection !== undefined ? { collection: input.collection } : {}),
              ...(input.state ? { state: checkedState(input.state, before.state) } : {}),
            })
            .eq("id", input.id)
            .eq("user_id", userId)
            .select("id, name, collection, updated_at, state")
            .single();
          if (error) throw error;
          return toApiMap(data);
        },
      }),
      apiDelete({
        name: "deleteMap",
        input: Id,
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("map_sessions")
            .delete()
            .eq("id", input.id)
            .eq("user_id", userId)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Map not found");
          return { id: data.id };
        },
      }),
    ),
  },
});
