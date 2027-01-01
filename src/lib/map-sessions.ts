import { parseMapState } from "./map-state";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { OverlayLayer } from "@/lib/map-layers";
import type { Drawing } from "@/lib/measure";

export interface MapState {
  bookmarks?: import("./gis").Bookmark[];
  basemapId: string;
  overlays: OverlayLayer[];
  drawings: Drawing[];
  view: { lat: number; lng: number; zoom: number } | null;
}

export interface MapSessionSummary {
  id: string;
  name: string;
  isPublic: boolean;
  updatedAt: string;
  collection: string | null;
}

export async function listMySessions(): Promise<MapSessionSummary[]> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return [];
  const { data, error } = await supabase
    .from("map_sessions")
    .select("id,name,is_public,updated_at,collection")
    .eq("user_id", u.user.id)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    isPublic: r.is_public,
    updatedAt: r.updated_at,
    collection: r.collection,
  }));
}

export async function loadSession(
  id: string,
): Promise<{ name: string; state: MapState; isMine: boolean; isPublic: boolean } | null> {
  // Visitors cannot read the saved-maps table; this returns only what a shared link may show.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data: rows, error } = await supabase.rpc("get_shared_map", { _id: id });
  if (error) throw new Error("Could not load the map. Check your connection and retry.");
  const data = rows?.[0];
  if (!data) return null;
  return {
    name: data.name,
    state: parseMapState(data.state),
    isMine: data.is_mine,
    isPublic: data.is_public,
  };
}

export async function saveSession(
  id: string | null,
  name: string,
  state: MapState,
): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Sign in to save maps.");
  const payload = { name, state: parseMapState(state) as unknown as NonNullable<Json> };
  if (id) {
    const { error } = await supabase
      .from("map_sessions")
      .update(payload)
      .eq("id", id)
      .eq("user_id", u.user.id)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return id;
  }
  const { data, error } = await supabase
    .from("map_sessions")
    .insert({ ...payload, user_id: u.user.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function setSessionPublic(id: string, isPublic: boolean) {
  const { error } = await supabase
    .from("map_sessions")
    .update({ is_public: isPublic })
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
}

/** File a saved map under a collection, or pass null to unfile it. */
export async function setSessionCollection(id: string, collection: string | null) {
  const { error } = await supabase
    .from("map_sessions")
    .update({ collection: collection?.trim().slice(0, 60) || null })
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
}

export async function deleteSession(id: string) {
  const { error } = await supabase.from("map_sessions").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
