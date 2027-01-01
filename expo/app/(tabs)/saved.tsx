import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Platform, Pressable, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { RowIcon, SectionTitle, timeAgo } from "@/components/map/parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { formatCoords } from "@/lib/map/geo";
import { basemapById } from "@/lib/map/sources";
import { collectionsOf, useMapStore, type Bookmark, type SavedMap } from "@/lib/map/store";
import { signOut } from "@/lib/supabase-auth";
import { hairline, useThemeColors } from "@/lib/theme";

type Row = { kind: "map"; map: SavedMap } | { kind: "place"; place: Bookmark };

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default function SavedScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { state, update, openSaved, flyTo, saved, mapsStatus, refreshMaps, removeSaved, email } = useMapStore();
  const [opening, setOpening] = useState<string | null>(null);

  // Maps saved on the website show up when this tab is opened.
  useFocusEffect(
    useCallback(() => {
      if (email) void refreshMaps();
    }, [email, refreshMaps]),
  );
  const { show } = useToast();

  const groups = [...collectionsOf(saved), null]
    .map((c) => ({
      title: c ?? (collectionsOf(saved).length ? "No collection" : "Maps"),
      data: saved.filter((m) => m.collection === c).map((map): Row => ({ kind: "map", map })),
    }))
    .filter((g) => g.data.length > 0);
  const sections = [...groups, { title: "Places", data: state.bookmarks.map((place): Row => ({ kind: "place", place })) }];

  const removeMap = (map: SavedMap) => {
    const { undo } = removeSaved(map.id);
    show({ message: `${map.name} deleted`, action: { label: "Undo", onPress: undo } });
  };
  const open = async (map: SavedMap) => {
    setOpening(map.id);
    try {
      await openSaved(map.id);
      router.navigate("/");
    } catch {
      show({ message: `Couldn't open ${map.name}. Check your connection and try again.` });
    } finally {
      setOpening(null);
    }
  };
  const removePlace = (place: Bookmark) => {
    const before = state.bookmarks;
    update((s) => ({ ...s, bookmarks: s.bookmarks.filter((b) => b.id !== place.id) }));
    show({ message: `${place.name} removed`, action: { label: "Undo", onPress: () => update((s) => ({ ...s, bookmarks: before })) } });
  };

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        readable,
        { paddingTop: Platform.OS === "ios" ? 0 : insets.top, paddingBottom: (Platform.OS === "web" ? clearance : 16) + 16 },
      ]}
      sections={sections}
      keyExtractor={(row) => (row.kind === "map" ? row.map.id : row.place.id)}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View className="gap-inset px-margin pt-inset">
          <Text accessibilityRole="header" className="text-[34px] font-bold leading-[41px]">
            Saved
          </Text>
          {mapsStatus === "signed-out" ? (
            <View className="gap-stack">
              <Text className="text-muted-foreground">
                Sign in to save maps to your account and open the ones you made on the Tylers Mapping website.
              </Text>
              <Button className="min-h-[52px]" onPress={() => router.push("/sign-in")}>
                Sign in
              </Button>
            </View>
          ) : mapsStatus === "unavailable" ? (
            <Text className="text-muted-foreground">Saved maps aren't available in this preview.</Text>
          ) : (
            <Button className="min-h-[52px]" onPress={() => router.push("/save")}>
              Save the current map
            </Button>
          )}
          {mapsStatus === "loading" ? (
            <View className="gap-stack pt-stack" accessibilityLabel="Loading your maps">
              {[0, 1, 2].map((i) => (
                <View key={i} className="gap-2">
                  <View className="h-4 w-2/3 rounded bg-muted" />
                  <View className="h-3 w-1/2 rounded bg-muted" />
                </View>
              ))}
            </View>
          ) : null}
          {mapsStatus === "failed" ? (
            <View className="gap-stack">
              <Text className="text-muted-foreground">Couldn't load your saved maps. Check your connection.</Text>
              <Button variant="tinted" onPress={() => void refreshMaps()}>
                Retry
              </Button>
            </View>
          ) : null}
          {mapsStatus === "ready" && saved.length === 0 ? (
            <Text className="text-muted-foreground">
              Saved maps keep your view, basemap, layers, drawings and places together, here and on the website.
            </Text>
          ) : null}
        </View>
      }
      ListFooterComponent={
        email ? (
          <View className="gap-stack px-margin pt-group">
            <Text variant="caption">Signed in as {email}</Text>
            <Button variant="tinted" onPress={() => void signOut()}>
              Sign out
            </Button>
          </View>
        ) : undefined
      }
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      renderSectionFooter={({ section }) =>
        section.title === "Places" && section.data.length === 0 ? (
          <Text className="px-margin text-muted-foreground">Places you save with the bookmark button are kept with the map you save them in.</Text>
        ) : null
      }
      renderItem={({ item, index }) => {
        const line = index > 0 ? { borderTopWidth: hairline, borderTopColor: colors.border } : undefined;
        if (item.kind === "map") {
          const { map } = item;
          const current = map.id === state.currentMapId;
          return (
            <View className="ml-margin flex-row items-center pr-stack" style={[{ minHeight: 64 }, line]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${map.name}`}
                disabled={opening !== null}
                onPress={() => void open(map)}
                className="flex-1 py-stack active:opacity-60"
              >
                <Text className="font-semibold">{map.name}</Text>
                <Text variant="caption">
                  {opening === map.id ? "Opening… · " : current ? "Open now · " : ""}
                  {basemapById(map.basemapId).name} · {count(map.drawingCount, "drawing")} · {timeAgo(map.updatedAt)}
                </Text>
              </Pressable>
              <RowIcon sf="trash" label={`Delete ${map.name}`} onPress={() => removeMap(map)} />
            </View>
          );
        }
        const { place } = item;
        return (
          <View className="ml-margin flex-row items-center pr-stack" style={[{ minHeight: 64 }, line]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Go to ${place.name}`}
              onPress={() => {
                flyTo({ lat: place.lat, lng: place.lng, zoom: place.zoom });
                router.navigate("/");
              }}
              className="flex-1 py-stack active:opacity-60"
            >
              <Text className="font-semibold">{place.name}</Text>
              <Text variant="caption">{formatCoords(place.lat, place.lng)}</Text>
            </Pressable>
            <RowIcon sf="trash" label={`Remove ${place.name}`} onPress={() => removePlace(place)} />
          </View>
        );
      }}
    />
  );
}
