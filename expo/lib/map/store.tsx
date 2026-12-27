import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { starterLayers } from "./catalog";
import type { Drawing } from "./geo";
import type { MapLayer } from "./sources";
import type { MapView } from "./vector";

export interface Bookmark extends MapView {
  id: string;
  name: string;
}

export interface SavedMap {
  id: string;
  name: string;
  collection: string | null;
  updatedAt: number;
  /** A sample that ships with the app, until it is deleted. */
  example?: boolean;
  basemapId: string;
  layers: MapLayer[];
  drawings: Drawing[];
  view: MapView;
}

export interface MapState {
  basemapId: string;
  layers: MapLayer[];
  drawings: Drawing[];
  view: MapView;
  bookmarks: Bookmark[];
  saved: SavedMap[];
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
    bookmarks: [
      { id: "bm-banff", name: "Banff townsite", lat: 51.1784, lng: -115.5708, zoom: 13 },
      { id: "bm-halifax", name: "Halifax Harbour", lat: 44.6476, lng: -63.5728, zoom: 12 },
    ],
    saved: [
      {
        id: "example-lake-louise",
        name: "Lake Louise shoreline walk",
        collection: "Rockies",
        updatedAt: Date.now() - 6 * 86400000,
        example: true,
        basemapId: "esri-topo",
        layers: [],
        view: { lat: 51.4135, lng: -116.2295, zoom: 14 },
        drawings: [
          {
            id: "ex-line",
            kind: "line",
            label: "Lakeshore trail",
            points: [
              [51.417, -116.2165],
              [51.4158, -116.2235],
              [51.4135, -116.23],
              [51.4112, -116.237],
              [51.4096, -116.242],
            ],
          },
          { id: "ex-pin", kind: "note", label: "Trailhead", points: [[51.4175, -116.216]] },
        ],
      },
    ],
    currentMapId: null,
    locationExplained: false,
  };
}

interface Store {
  state: MapState;
  /** False until what was saved on this phone has been read. */
  ready: boolean;
  update: (change: (s: MapState) => MapState) => void;
  target: FlyTarget | null;
  flyTo: (to: Omit<FlyTarget, "nonce">) => void;
  /** Keeps the map as it is now under a name; returns the saved map. */
  saveCurrent: (name: string, collection: string | null) => SavedMap;
  openSaved: (id: string) => void;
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
        const stored = JSON.parse(raw) as Partial<MapState>;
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

  const saveCurrent = useCallback((name: string, collection: string | null) => {
    const s = stateRef.current;
    const existing = s.saved.find((m) => m.id === s.currentMapId && m.name === name);
    const map: SavedMap = {
      id: existing?.id ?? newId(),
      name,
      collection,
      updatedAt: Date.now(),
      basemapId: s.basemapId,
      layers: s.layers,
      drawings: s.drawings,
      view: s.view,
    };
    setState((cur) => ({
      ...cur,
      currentMapId: map.id,
      saved: [map, ...cur.saved.filter((m) => m.id !== map.id)],
    }));
    return map;
  }, []);

  const openSaved = useCallback(
    (id: string) => {
      const map = stateRef.current.saved.find((m) => m.id === id);
      if (!map) return;
      setState((cur) => ({
        ...cur,
        basemapId: map.basemapId,
        layers: map.layers,
        drawings: map.drawings,
        view: map.view,
        currentMapId: map.id,
      }));
      flyTo({ ...map.view });
    },
    [flyTo],
  );

  const value = useMemo(
    () => ({ state, ready, update, target, flyTo, saveCurrent, openSaved }),
    [state, ready, update, target, flyTo, saveCurrent, openSaved],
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
