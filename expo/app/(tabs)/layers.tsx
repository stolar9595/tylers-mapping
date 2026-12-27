import { Image } from "expo-image";
import { router } from "expo-router";
import { FlatList, Platform, Pressable, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { RowIcon, SectionTitle } from "@/components/map/parts";
import { Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { DRAWING_COLOR, drawingSummary, type Drawing } from "@/lib/map/geo";
import { BASEMAPS, basemapSource, tileUrl, type MapLayer } from "@/lib/map/sources";
import { useMapStore } from "@/lib/map/store";
import { hairline, useThemeColors } from "@/lib/theme";

type Row = { kind: "layer"; layer: MapLayer } | { kind: "drawing"; drawing: Drawing };

const KIND_NAME = { note: "Pin", line: "Line", area: "Area" } as const;

export default function LayersScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { state, update } = useMapStore();

  const sections = [
    { title: "On the map", data: state.layers.map((layer): Row => ({ kind: "layer", layer })) },
    { title: "Drawings", data: state.drawings.map((drawing): Row => ({ kind: "drawing", drawing })) },
  ];

  const setVisible = (id: string, visible: boolean) =>
    update((s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, visible } : l)) }));

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        readable,
        { paddingTop: Platform.OS === "ios" ? 0 : insets.top, paddingBottom: (Platform.OS === "web" ? clearance : 16) + 16 },
      ]}
      sections={sections}
      keyExtractor={(row) => (row.kind === "layer" ? row.layer.id : row.drawing.id)}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View>
          <Text accessibilityRole="header" className="px-margin pt-inset text-[34px] font-bold leading-[41px]">
            Layers
          </Text>
          <Text className="px-margin pb-item pt-group text-[22px] font-bold">Basemap</Text>
          <FlatList
            horizontal
            data={BASEMAPS}
            keyExtractor={(b) => b.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
            renderItem={({ item }) => {
              const selected = item.id === state.basemapId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.name} basemap`}
                  onPress={() => {
                    tick();
                    update((s) => ({ ...s, basemapId: item.id }));
                  }}
                  className="w-[104px] gap-stack active:opacity-80"
                >
                  <View
                    className="overflow-hidden rounded-[18px]"
                    style={{ borderWidth: selected ? 3 : hairline, borderColor: selected ? colors.primary : colors.border }}
                  >
                    <Image
                      source={{ uri: tileUrl(basemapSource(item), 4, 5, 4) }}
                      style={{ width: "100%", aspectRatio: 1, backgroundColor: colors.muted }}
                      contentFit="cover"
                      transition={200}
                    />
                  </View>
                  <Text className={selected ? "text-center text-[13px] font-bold" : "text-center text-[13px] text-muted-foreground"}>
                    {item.name}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      }
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      renderItem={({ item, index }) => {
        const line = index > 0 ? { borderTopWidth: hairline, borderTopColor: colors.border } : undefined;
        if (item.kind === "layer") {
          const { layer } = item;
          return (
            <View className="ml-margin flex-row items-center gap-stack pr-stack" style={[{ minHeight: 60 }, line]}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: layer.color }} />
              <View className="flex-1 py-stack">
                <Toggle
                  label={layer.name}
                  detail={`${layer.category ?? "Layer"} · ${Math.round(layer.opacity * 100)}%`}
                  value={layer.visible}
                  onChange={(v) => setVisible(layer.id, v)}
                />
              </View>
              <RowIcon
                sf="slider.horizontal.3"
                label={`Settings for ${layer.name}`}
                onPress={() => router.push({ pathname: "/layer/[id]", params: { id: layer.id } })}
              />
            </View>
          );
        }
        const { drawing } = item;
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/drawing/[id]", params: { id: drawing.id } })}
            className="ml-margin flex-row items-center gap-item pr-margin active:opacity-60"
            style={[{ minHeight: 60 }, line]}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: drawing.color ?? DRAWING_COLOR }} />
            <View className="flex-1 py-stack">
              <Text>{drawing.label || KIND_NAME[drawing.kind]}</Text>
              <Text variant="caption">
                {drawing.kind === "note" ? "Pin" : `${KIND_NAME[drawing.kind]} · ${drawingSummary(drawing)}`}
              </Text>
            </View>
          </Pressable>
        );
      }}
      renderSectionFooter={({ section }) =>
        section.title === "On the map" ? (
          <View className="gap-item px-margin pt-item">
            {section.data.length === 0 ? (
              <Text className="text-muted-foreground">Weather, boundaries, terrain and more will appear here once you add them.</Text>
            ) : null}
            <Button variant="tinted" onPress={() => router.push("/catalog")}>
              Add layers
            </Button>
          </View>
        ) : section.data.length === 0 ? (
          <Text className="px-margin text-muted-foreground">
            Pins, lines and areas you add with the tools on the map will be listed here.
          </Text>
        ) : null
      }
    />
  );
}
