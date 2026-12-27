import { router } from "expo-router";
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
import { hairline, useThemeColors } from "@/lib/theme";

type Row = { kind: "map"; map: SavedMap } | { kind: "place"; place: Bookmark };

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default function SavedScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { state, update, openSaved, flyTo } = useMapStore();
  const { show } = useToast();

  const groups = [...collectionsOf(state.saved), null]
    .map((c) => ({
      title: c ?? (collectionsOf(state.saved).length ? "No collection" : "Maps"),
      data: state.saved.filter((m) => m.collection === c).map((map): Row => ({ kind: "map", map })),
    }))
    .filter((g) => g.data.length > 0);
  const sections = [...groups, { title: "Places", data: state.bookmarks.map((place): Row => ({ kind: "place", place })) }];

  const removeMap = (map: SavedMap) => {
    const before = state.saved;
    update((s) => ({ ...s, saved: s.saved.filter((m) => m.id !== map.id), currentMapId: s.currentMapId === map.id ? null : s.currentMapId }));
    show({ message: `${map.name} deleted`, action: { label: "Undo", onPress: () => update((s) => ({ ...s, saved: before })) } });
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
          <Button className="min-h-[52px]" onPress={() => router.push("/save")}>
            Save the current map
          </Button>
          {state.saved.length === 0 ? (
            <Text className="text-muted-foreground">
              Saved maps keep your view, basemap, layers and drawings together, so you can come back to them.
            </Text>
          ) : null}
        </View>
      }
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      renderSectionFooter={({ section }) =>
        section.title === "Places" && section.data.length === 0 ? (
          <Text className="px-margin text-muted-foreground">Places you save with the bookmark button on the map will be listed here.</Text>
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
                onPress={() => {
                  openSaved(map.id);
                  router.navigate("/");
                }}
                className="flex-1 py-stack active:opacity-60"
              >
                <Text className="font-semibold">{map.name}</Text>
                <Text variant="caption">
                  {map.example ? "Example · " : current ? "Open now · " : ""}
                  {basemapById(map.basemapId).name} · {count(map.drawings.length, "drawing")} · {timeAgo(map.updatedAt)}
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
