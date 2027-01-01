import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import {
  ApiCollection,
  ApiMap,
  ApiMapName,
  ApiMapState,
  ApiMapSummary,
  toPhoneState,
  toWebState,
} from "@/lib/api-schemas/map";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import type { Json } from "@/integrations/supabase/types";
import { parseMapState } from "@/lib/map-state";

type Row = { id: string; name: string; collection: string | null; updated_at: string; state: unknown };

export function toApiMap(row: Row) {
  const state = toPhoneState(row.state);
  return {
    id: row.id,
    name: row.name,
    collection: row.collection,
    updatedAt: new Date(row.updated_at).toISOString(),
    basemapId: state.basemapId,
    drawingCount: state.drawings.length,
    state,
  };
}

/** Validate with the website's own rules, so the phone can never store a map the website rejects. */
export function checkedState(phone: z.infer<typeof ApiMapState>, stored: unknown): NonNullable<Json> {
  try {
    return parseMapState(toWebState(phone, stored)) as unknown as NonNullable<Json>;
  } catch {
    throw apiError(400, "This map has a layer or drawing that cannot be saved.");
  }
}

export const Route = createFileRoute("/api/public/maps")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMaps",
        output: z.object({ maps: z.array(ApiMapSummary) }),
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase
            .from("map_sessions")
            .select("id, name, collection, updated_at, basemap:state->>basemapId, drawings:state->drawings")
            .eq("user_id", userId)
            .order("updated_at", { ascending: false })
            .order("id")
            .limit(500);
          if (error) throw error;
          const rows = data as unknown as (Omit<Row, "state"> & { basemap: string | null; drawings: unknown })[];
          return {
            maps: rows.map((r) => ({
              id: r.id,
              name: r.name,
              collection: r.collection,
              updatedAt: new Date(r.updated_at).toISOString(),
              basemapId: r.basemap ?? "osm",
              drawingCount: Array.isArray(r.drawings) ? r.drawings.length : 0,
            })),
          };
        },
      }),
      apiPost({
        name: "createMap",
        input: z.object({ name: ApiMapName, collection: ApiCollection, state: ApiMapState }),
        output: ApiMap,
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("map_sessions")
            .insert({
              user_id: userId,
              name: input.name,
              collection: input.collection,
              state: checkedState(input.state, null),
            })
            .select("id, name, collection, updated_at, state")
            .single();
          if (error) throw error;
          return toApiMap(data);
        },
      }),
    ),
  },
});
