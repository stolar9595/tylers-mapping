import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { Floating } from "@/components/map/Floating";
import { MapCanvas } from "@/components/map/MapCanvas";
import { MapOverlay, type Draft } from "@/components/map/MapOverlay";
import { useVectorData } from "@/components/map/useVectorData";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import {
  formatArea,
  formatCoords,
  formatDistance,
  latToY,
  lngToX,
  LOCATION_COLOR,
  pathLength,
  polygonArea,
  type Drawing,
  type LatLng,
} from "@/lib/map/geo";
import { locate, locationAvailable, hasLocationPermission } from "@/lib/map/location";
import { basemapById } from "@/lib/map/sources";
import { newId, useMapStore } from "@/lib/map/store";
import { featureContains, featureFacts, featureTitle, type Feature, type MapView } from "@/lib/map/vector";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Place {
  name: string;
  detail: string;
  lat: number;
  lng: number;
}
type Search = { status: "idle" } | { status: "loading" } | { status: "failed" } | { status: "done"; places: Place[] };
type Mode = "line" | "area" | null;

interface Picked {
  title: string;
  layer: string;
  facts: [string, string][];
}

const TOOLS = [
  { kind: "note", label: "Pin", sf: "mappin", android: "location_on" },
  { kind: "line", label: "Line", sf: "scribble", android: "timeline" },
  { kind: "area", label: "Area", sf: "hexagon", android: "hexagon" },
] as const;

async function searchPlaces(query: string): Promise<Place[]> {
  // Canada is preferred, never required.
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=5&viewbox=-141,83,-52,41&bounded=0&q=" +
    encodeURIComponent(query);
  const res = await fetch(url, Platform.OS === "web" ? undefined : { headers: { "User-Agent": "TylersMapping/1.0 (mobile app)" } });
  if (!res.ok) throw new Error("search failed");
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => {
    const [name, ...rest] = r.display_name.split(", ");
    return { name: name ?? r.display_name, detail: rest.join(", "), lat: Number(r.lat), lng: Number(r.lon) };
  });
}

function IconButton({ sf, android, label, onPress, active }: { sf: string; android?: string; label: string; onPress: () => void; active?: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="active:opacity-70">
      <Floating className="min-h-[48px] min-w-[48px] items-center justify-center rounded-full">
        <SymbolView
          {...symbolProps(sf as never, android ? { android: android as never } : {})}
          size={22}
          tintColor={active ? LOCATION_COLOR : colors.foreground}
        />
      </Floating>
    </Pressable>
  );
}

export default function MapScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const webClearance = useTabBarClearance();
  const { state, update, target, flyTo } = useMapStore();
  const { show } = useToast();

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [mode, setMode] = useState<Mode>(null);
  const [points, setPoints] = useState<LatLng[]>([]);
  const [placing, setPlacing] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [location, setLocation] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [primer, setPrimer] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const initialView = useRef(state.view).current;

  const bottom = Platform.select({ web: webClearance, ios: insets.bottom + 72, default: 16 });
  useToastClearance(bottom + 76 - insets.bottom);

  const basemap = basemapById(state.basemapId);
  const { vectors, failed } = useVectorData(state.layers, state.view, size.width, size.height);

  const failedKey = failed.map((l) => l.id).join("|");
  useEffect(() => {
    if (failed[0]) show({ message: `Couldn't load ${failed[0].name}. Check your connection.`, symbol: "exclamationmark.triangle" });
    // Announce each new failure once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedKey]);

  const onViewChange = useCallback((view: MapView) => update((s) => ({ ...s, view })), [update]);

  const draft: Draft | null = useMemo(() => (mode ? { kind: mode, points } : null), [mode, points]);

  const runSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    Keyboard.dismiss();
    setSearch({ status: "loading" });
    try {
      setSearch({ status: "done", places: await searchPlaces(q) });
    } catch {
      setSearch({ status: "failed" });
    }
  }, [query]);

  const goTo = (place: Place) => {
    setQuery(place.name);
    setSearch({ status: "idle" });
    flyTo({ lat: place.lat, lng: place.lng, zoom: Math.max(state.view.zoom, 12) });
  };

  const findMe = useCallback(async () => {
    setPrimer(false);
    setLocating(true);
    const result = await locate();
    setLocating(false);
    if (result.ok) {
      setLocation(result.at);
      flyTo({ lat: result.at[0], lng: result.at[1], zoom: Math.max(state.view.zoom, 14) });
    } else if (result.reason === "denied") {
      show({ message: "Location is off for Tylers Mapping. Turn it on in Settings.", symbol: "location" });
    } else if (result.reason === "unavailable") {
      show({ message: "Location isn't available on this phone yet.", symbol: "location" });
    } else {
      show({ message: "Couldn't find where you are. Try again outdoors.", symbol: "location" });
    }
  }, [flyTo, show, state.view.zoom]);

  const onLocate = async () => {
    if (!locationAvailable) return void findMe();
    if (!state.locationExplained && !(await hasLocationPermission())) {
      update((s) => ({ ...s, locationExplained: true }));
      setPrimer(true);
      return;
    }
    void findMe();
  };

  const savePlace = () => {
    const id = newId();
    const name = query.trim() || formatCoords(state.view.lat, state.view.lng);
    update((s) => ({ ...s, bookmarks: [{ id, name: name.slice(0, 80), ...s.view }, ...s.bookmarks] }));
    tick();
    show({
      message: "Place saved",
      symbol: "bookmark.fill",
      action: { label: "Undo", onPress: () => update((s) => ({ ...s, bookmarks: s.bookmarks.filter((b) => b.id !== id) })) },
    });
  };

  const addDrawing = (drawing: Drawing) => update((s) => ({ ...s, drawings: [...s.drawings, drawing] }));

  const startTool = (kind: "note" | "line" | "area") => {
    setPicked(null);
    setSearch({ status: "idle" });
    if (kind === "note") {
      setPlacing(true);
      setMode(null);
    } else {
      setPlacing(false);
      setMode(kind);
    }
    setPoints([]);
  };

  const cancelTool = () => {
    setMode(null);
    setPlacing(false);
    setPoints([]);
  };

  const finish = () => {
    if (!mode) return;
    const id = newId();
    const measure = mode === "line" ? formatDistance(pathLength(points)) : formatArea(polygonArea(points));
    addDrawing({ id, kind: mode, points });
    show({
      message: `${mode === "line" ? "Line" : "Area"} added · ${measure}`,
      symbol: "checkmark.circle.fill",
      action: { label: "Name it", onPress: () => router.push({ pathname: "/drawing/[id]", params: { id } }) },
    });
    cancelTool();
  };

  const onTap = useCallback(
    (lat: number, lng: number) => {
      Keyboard.dismiss();
      if (placing) {
        const id = newId();
        update((s) => ({ ...s, drawings: [...s.drawings, { id, kind: "note", points: [[lat, lng]], label: "Pin" }] }));
        setPlacing(false);
        tick();
        router.push({ pathname: "/drawing/[id]", params: { id } });
        return;
      }
      if (mode) {
        tick();
        setPoints((p) => [...p, [lat, lng]]);
        return;
      }
      setSearch((s) => (s.status === "done" || s.status === "failed" ? { status: "idle" } : s));
      // Distances on screen, in points, from the tap to things that can be picked.
      const ws = 256 * Math.pow(2, state.view.zoom);
      const tx = lngToX(lng) * ws;
      const ty = latToY(lat) * ws;
      const dist = (p: LatLng) => Math.hypot(lngToX(p[1]) * ws - tx, latToY(p[0]) * ws - ty);
      const drawing = [...state.drawings].reverse().find((d) => d.points.some((p) => dist(p) < 24));
      if (drawing) {
        router.push({ pathname: "/drawing/[id]", params: { id: drawing.id } });
        return;
      }
      let best: { feature: Feature; layer: string; d: number } | null = null;
      for (const v of vectors) {
        for (const f of v.features) {
          const g = f.geometry;
          if (g?.type !== "Point") continue;
          const [plng, plat] = g.coordinates as [number, number];
          const d = dist([plat, plng]);
          if (d < 22 && (!best || d < best.d)) best = { feature: f, layer: v.layer.name, d };
        }
      }
      if (!best) {
        for (const v of [...vectors].reverse()) {
          const hit = v.features.find((f) => featureContains(f, lng, lat));
          if (hit) {
            best = { feature: hit, layer: v.layer.name, d: 0 };
            break;
          }
        }
      }
      setPicked(best ? { title: featureTitle(best.feature), layer: best.layer, facts: featureFacts(best.feature) } : null);
    },
    [placing, mode, state.view.zoom, state.drawings, vectors, update],
  );

  const renderOverlay = useCallback(
    (view: MapView, width: number, height: number, pad: number) => (
      <MapOverlay
        view={view}
        width={width}
        height={height}
        pad={pad}
        vectors={vectors}
        drawings={state.drawings}
        draft={draft}
        location={location}
      />
    ),
    [vectors, state.drawings, draft, location],
  );

  const measurement =
    mode === "line"
      ? points.length > 1
        ? formatDistance(pathLength(points))
        : "Tap the map to trace a line"
      : mode === "area"
        ? points.length > 2
          ? formatArea(polygonArea(points))
          : "Tap the map to outline an area"
        : "";
  const canFinish = mode === "line" ? points.length > 1 : points.length > 2;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View
        style={{ flex: 1, backgroundColor: colors.muted }}
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      >
        <MapCanvas
          initialView={initialView}
          target={target}
          basemap={basemap}
          layers={state.layers}
          tracing={mode !== null || placing}
          onViewChange={onViewChange}
          onTap={onTap}
          renderOverlay={renderOverlay}
        />

        <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, top: insets.top + 8 }} className="gap-stack">
          <Floating className="flex-row items-center pl-inset">
            <SymbolView {...symbolProps("magnifyingglass")} size={20} tintColor={colors.mutedForeground} />
            <Input
              className="flex-1 bg-transparent px-3"
              placeholder="Search places in Canada and beyond"
              accessibilityLabel="Search places"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={runSearch}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                onPress={() => {
                  setQuery("");
                  setSearch({ status: "idle" });
                }}
              >
                <SymbolView {...symbolProps("xmark.circle.fill")} size={18} tintColor={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </Floating>

          {search.status !== "idle" ? (
            <Floating className="overflow-hidden">
              {search.status === "loading" ? (
                <View className="gap-item p-inset" accessibilityLabel="Searching">
                  {[0.7, 0.5, 0.6].map((wd) => (
                    <View key={wd} className="h-4 rounded-full bg-muted" style={{ width: `${wd * 100}%` }} />
                  ))}
                </View>
              ) : search.status === "failed" ? (
                <View className="gap-stack p-inset">
                  <Text>Couldn't search for places. Check your connection.</Text>
                  <Button variant="tinted" onPress={runSearch}>
                    Retry
                  </Button>
                </View>
              ) : search.places.length === 0 ? (
                <Text className="p-inset text-muted-foreground">No places found for "{query.trim()}".</Text>
              ) : (
                search.places.map((place, i) => (
                  <Pressable
                    key={`${place.lat}:${place.lng}`}
                    accessibilityRole="button"
                    onPress={() => goTo(place)}
                    className="min-h-[52px] justify-center px-inset py-stack active:bg-secondary"
                    style={i > 0 ? { borderTopWidth: 0.5, borderTopColor: colors.border } : undefined}
                  >
                    <Text className="font-semibold">{place.name}</Text>
                    {place.detail ? (
                      <Text variant="caption" numberOfLines={1}>
                        {place.detail}
                      </Text>
                    ) : null}
                  </Pressable>
                ))
              )}
            </Floating>
          ) : null}

          <View pointerEvents="box-none" className="items-end gap-stack">
            <IconButton
              sf={location ? "location.fill" : "location"}
              android="my_location"
              label={locating ? "Finding where you are" : "Show where I am"}
              onPress={onLocate}
              active={location !== null || locating}
            />
            <IconButton sf="bookmark" label="Save this place" onPress={savePlace} />
          </View>
        </View>

        <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom }} className="gap-stack">
          <Text
            pointerEvents="none"
            className="self-start rounded-full bg-card/80 px-2 py-0.5 text-[11px] text-foreground"
            numberOfLines={1}
          >
            {basemap.attribution}
          </Text>

          {primer ? (
            <Floating className="gap-item p-inset">
              <View className="flex-row items-center gap-item">
                <SymbolView {...symbolProps("location.fill", { android: "my_location" as never })} size={28} tintColor={LOCATION_COLOR} />
                <Text variant="subtitle" className="flex-1">
                  See where you are on the map
                </Text>
              </View>
              <Text className="text-muted-foreground">
                Tylers Mapping uses your location only to show a dot on the map and centre it on you. It stays on this phone.
              </Text>
              <Button onPress={findMe}>Continue</Button>
            </Floating>
          ) : picked ? (
            <Floating className="p-inset">
              <View className="flex-row items-start gap-item">
                <View className="flex-1">
                  <Text variant="subtitle">{picked.title}</Text>
                  <Text variant="caption">{picked.layer}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={() => setPicked(null)}
                  className="-mr-2 -mt-2 min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                >
                  <SymbolView {...symbolProps("xmark")} size={18} tintColor={colors.mutedForeground} />
                </Pressable>
              </View>
              {picked.facts.map(([k, v]) => (
                <View key={k} className="flex-row gap-item py-inline">
                  <Text variant="caption" className="w-[38%] capitalize">
                    {k}
                  </Text>
                  <Text className="flex-1 text-[15px]">{v}</Text>
                </View>
              ))}
            </Floating>
          ) : mode || placing ? (
            <Floating className="flex-row items-center gap-stack p-stack pl-inset">
              <Text className="flex-1 font-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                {placing ? "Tap the map to drop a pin" : measurement}
              </Text>
              {mode && points.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Undo last point"
                  onPress={() => setPoints((p) => p.slice(0, -1))}
                  className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control active:bg-secondary"
                >
                  <SymbolView {...symbolProps("arrow.uturn.backward")} size={20} tintColor={colors.foreground} />
                </Pressable>
              ) : null}
              <Button variant="ghost" onPress={cancelTool}>
                Cancel
              </Button>
              {mode ? (
                <Button onPress={finish} disabled={!canFinish} className={canFinish ? undefined : "opacity-40"}>
                  Done
                </Button>
              ) : null}
            </Floating>
          ) : (
            <Floating className="flex-row self-center p-inline">
              {TOOLS.map((tool) => (
                <Pressable
                  key={tool.kind}
                  accessibilityRole="button"
                  accessibilityLabel={`Add a ${tool.label.toLowerCase()}`}
                  onPress={() => startTool(tool.kind)}
                  className="min-h-[52px] min-w-[84px] flex-row items-center justify-center gap-stack rounded-[18px] px-inset active:bg-secondary"
                >
                  <SymbolView {...symbolProps(tool.sf as never, { android: tool.android as never })} size={20} tintColor={colors.foreground} />
                  <Text className="font-semibold">{tool.label}</Text>
                </Pressable>
              ))}
            </Floating>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
