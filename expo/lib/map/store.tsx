import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  ApiError,
  UNKNOWN_ENUM_VALUE,
  createMap,
  deleteMap,
  getMap,
  listMaps,
  updateMap,
  type CreateMapInput,
  type GetMapOutput,
  type ListMapsOutput,
} from "../api.gen";
import { isBackendAvailable } from "../lovable-api";
import { getAccessToken, useSession } from "../supabase-auth";
import { starterLayers } from "./catalog";
import type { Drawing } from "./geo";
import type { MapLayer } from "./sources";
import type { MapView } from "./vector";

export interface Bookmark extends MapView {
  id: string;
  name: string;
}

/** A map kept on the account, as the list shows it. */
export interface SavedMap {
  id: string;
  name: string;
  collection: string | null;
  updatedAt: number;
  basemapId: string;
  drawingCount: number;
}

/** Where the list of account maps stands. */
export type MapsStatus = "signed-out" | "loading" | "ready" | "failed" | "unavailable";

export interface MapState {
  basemapId: string;
  layers: MapLayer[];
  drawings: Drawing[];
  view: MapView;
  /** Places kept with the current map. */
  bookmarks: Bookmark[];
  /** The saved map the current one was opened from or saved as. */
  currentMapId: string | null;
  locationExplained: boolean;
}

export interface FlyTarget extends Partial<MapView> {
  lat: number;
  lng: number;
  nonce: number;
}

const STORAGE_KEY = "tylers-mapping-v1";
export const DEFAULT_VIEW: MapView = { lat: 58, lng: -98, zoom: 3 };

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function initialState(): MapState {
  return {
    basemapId: "osm",
    layers: starterLayers(),
    drawings: [],
    view: DEFAULT_VIEW,
    bookmarks: [],
    currentMapId: null,
    locationExplained: false,
  };
}

const KNOWN_TYPES = ["tile", "wms", "esri-feature", "esri-dynamic", "geojson"];

type RemoteState = GetMapOutput["state"];

function toSummary(m: ListMapsOutput["maps"][number]): SavedMap {
  return { id: m.id, name: m.name, collection: m.collection, updatedAt: Date.parse(m.updatedAt), basemapId: m.basemapId, drawingCount: m.drawingCount };
}

/** What the account stores for the map as it is now. */
function toRemote(s: MapState): CreateMapInput["state"] {
  return {
    basemapId: s.basemapId,
    layers: s.layers,
    drawings: s.drawings,
    bookmarks: s.bookmarks.map(({ name, lat, lng, zoom }) => ({ name: name.slice(0, 80) || "Place", lat, lng, zoom })),
    view: s.view,
  };
}

function fromRemote(r: RemoteState): Pick<MapState, "basemapId" | "layers" | "drawings" | "bookmarks" | "view"> {
  return {
    basemapId: r.basemapId,
    // A layer or drawing kind added after this version of the app was made is left out rather than drawn wrongly.
    layers: r.layers.filter((l) => KNOWN_TYPES.includes(l.type)) as MapLayer[],
    drawings: r.drawings.filter((d) => d.kind !== UNKNOWN_ENUM_VALUE) as Drawing[],
    bookmarks: r.bookmarks.map((b, i) => ({ ...b, id: `bm-${i}-${b.name}` })),
    view: r.view ?? DEFAULT_VIEW,
  };
}

interface Store {
  state: MapState;
  /** False until what was kept on this phone has been read. */
  ready: boolean;
  update: (change: (s: MapState) => MapState) => void;
  target: FlyTarget | null;
  flyTo: (to: Omit<FlyTarget, "nonce">) => void;
  /** The signed-in account's email, or null when signed out. */
  email: string | null;
  /** The account's saved maps, newest first. */
  saved: SavedMap[];
  mapsStatus: MapsStatus;
  refreshMaps: () => Promise<void>;
  /** Saves the map as it is now to the account under a name. Throws when it cannot be saved. */
  saveCurrent: (name: string, collection: string | null) => Promise<SavedMap>;
  /** Opens one of the account's maps. Throws when it cannot be loaded. */
  openSaved: (id: string) => Promise<void>;
  /** Hides a map at once and deletes it from the account a few seconds later, unless undone. */
  removeSaved: (id: string) => { undo: () => void };
}

const Ctx = createContext<Store | null>(null);

export function MapStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<MapState>(initialState);
  const [ready, setReady] = useState(false);
  const [target, setTarget] = useState<FlyTarget | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const flyTo = useCallback((to: Omit<FlyTarget, "nonce">) => setTarget({ ...to, nonce: Date.now() + Math.random() }), []);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        // Earlier versions kept saved maps and two sample places on the phone; maps now live on the account.
        const { saved: _old, ...stored } = JSON.parse(raw) as Partial<MapState> & { saved?: unknown };
        if (stored.bookmarks) stored.bookmarks = stored.bookmarks.filter((b) => b.id !== "bm-banff" && b.id !== "bm-halifax");
        if (stored.currentMapId?.startsWith("example-")) stored.currentMapId = null;
        setState((s) => ({ ...s, ...stored }));
        if (stored.view) flyTo({ ...stored.view });
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, [flyTo]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [state, ready]);

  const update = useCallback((change: (s: MapState) => MapState) => setState(change), []);

  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const [saved, setSaved] = useState<SavedMap[]>([]);
  const [mapsStatus, setMapsStatus] = useState<MapsStatus>("loading");
  const pendingDeletes = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const refreshMaps = useCallback(async () => {
    if (!isBackendAvailable()) return setMapsStatus("unavailable");
    if (!(await getAccessToken())) return setMapsStatus("signed-out");
    try {
      const { maps } = await listMaps();
      setSaved(maps.map(toSummary).filter((m) => !pendingDeletes.current.has(m.id)));
      setMapsStatus("ready");
    } catch {
      setMapsStatus((cur) => (cur === "ready" ? cur : "failed"));
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    if (!userId) {
      setSaved([]);
      setMapsStatus(isBackendAvailable() ? "signed-out" : "unavailable");
      // A map opened from an account no longer belongs to whoever uses the phone next.
      setState((cur) => (cur.currentMapId ? { ...cur, currentMapId: null } : cur));
      return;
    }
    setMapsStatus("loading");
    void refreshMaps();
  }, [userId, sessionLoading, refreshMaps]);

  // Pick up maps saved on the website when the app comes back to the front.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && userId) void refreshMaps();
    });
    return () => sub.remove();
  }, [userId, refreshMaps]);

  const saveCurrent = useCallback(async (name: string, collection: string | null) => {
    const s = stateRef.current;
    const body = { name, collection, state: toRemote(s) };
    let map: GetMapOutput;
    try {
      map = s.currentMapId ? await updateMap({ id: s.currentMapId, ...body }) : await createMap(body);
    } catch (e) {
      // The open map was deleted elsewhere: keep the work by saving it as a new map.
      if (!(e instanceof ApiError && e.status === 404 && s.currentMapId)) throw e;
      map = await createMap(body);
    }
    const summary = toSummary(map);
    setState((cur) => ({ ...cur, currentMapId: summary.id }));
    setSaved((cur) => [summary, ...cur.filter((m) => m.id !== summary.id)]);
    return summary;
  }, []);

  const openSaved = useCallback(
    async (id: string) => {
      const map = await getMap({ id });
      const next = fromRemote(map.state);
      setState((cur) => ({ ...cur, ...next, currentMapId: map.id }));
      flyTo({ ...next.view });
    },
    [flyTo],
  );

  const removeSaved = useCallback(
    (id: string) => {
      const map = saved.find((m) => m.id === id);
      setSaved((cur) => cur.filter((m) => m.id !== id));
      const wasOpen = stateRef.current.currentMapId === id;
      if (wasOpen) setState((cur) => ({ ...cur, currentMapId: null }));
      const restore = () => {
        pendingDeletes.current.delete(id);
        if (map) setSaved((cur) => [...cur.filter((m) => m.id !== id), map].sort((a, b) => b.updatedAt - a.updatedAt));
        if (wasOpen) setState((cur) => (cur.currentMapId ? cur : { ...cur, currentMapId: id }));
      };
      const timer = setTimeout(() => {
        deleteMap({ id })
          .then(() => pendingDeletes.current.delete(id))
          .catch((e) => {
            if (e instanceof ApiError && e.status === 404) pendingDeletes.current.delete(id);
            else restore();
          });
      }, 5000);
      pendingDeletes.current.set(id, timer);
      return {
        undo: () => {
          clearTimeout(timer);
          restore();
        },
      };
    },
    [saved],
  );

  const email = session?.user.email ?? null;
  const value = useMemo(
    () => ({ state, ready, update, target, flyTo, email, saved, mapsStatus, refreshMaps, saveCurrent, openSaved, removeSaved }),
    [state, ready, update, target, flyTo, email, saved, mapsStatus, refreshMaps, saveCurrent, openSaved, removeSaved],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMapStore(): Store {
  const store = useContext(Ctx);
  if (!store) throw new Error("useMapStore needs MapStoreProvider");
  return store;
}

/** The collections saved maps are filed under, in alphabetical order. */
export function collectionsOf(saved: SavedMap[]): string[] {
  return Array.from(new Set(saved.map((m) => m.collection).filter((c): c is string => !!c))).sort((a, b) =>
    a.localeCompare(b),
  );
}
