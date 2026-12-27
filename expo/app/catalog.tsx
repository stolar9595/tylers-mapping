import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { CATEGORIES, DATASETS, datasetToLayer, type Dataset } from "@/lib/map/catalog";
import { useMapStore } from "@/lib/map/store";
import { hairline, useThemeColors } from "@/lib/theme";

const TYPE_NAME: Record<Dataset["type"], string> = {
  wms: "Map service",
  "esri-dynamic": "ArcGIS map service",
  "esri-feature": "ArcGIS features",
  geojson: "Shapes",
  tile: "Map tiles",
};

export default function CatalogScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { state, update } = useMapStore();
  const [query, setQuery] = useState("");
  const onMap = new Set(state.layers.map((l) => l.id));

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (d: Dataset) => !q || d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
    return CATEGORIES.map((title) => ({ title, data: DATASETS.filter((d) => d.category === title && match(d)) })).filter(
      (s) => s.data.length > 0,
    );
  }, [query]);

  const toggle = (d: Dataset) => {
    tick();
    update((s) =>
      s.layers.some((l) => l.id === d.id)
        ? { ...s, layers: s.layers.filter((l) => l.id !== d.id) }
        : { ...s, layers: [datasetToLayer(d), ...s.layers] },
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <SectionList
        style={{ flex: 1, backgroundColor: colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingBottom: insets.bottom + 32 }]}
        sections={sections}
        keyExtractor={(d) => d.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View className="px-margin pt-item">
            <Input
              placeholder="Search datasets"
              accessibilityLabel="Search datasets"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          </View>
        }
        ListEmptyComponent={
          <Text className="px-margin pt-group text-muted-foreground">No datasets match "{query.trim()}".</Text>
        }
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" className="bg-background px-margin pb-stack pt-group text-[22px] font-bold">
            {section.title}
          </Text>
        )}
        renderItem={({ item, index }) => {
          const added = onMap.has(item.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${added ? "Remove" : "Add"} ${item.name}`}
              onPress={() => toggle(item)}
              className="ml-margin flex-row items-center gap-item pr-margin active:opacity-60"
              style={[{ minHeight: 60 }, index > 0 ? { borderTopWidth: hairline, borderTopColor: colors.border } : undefined]}
            >
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: item.color }} />
              <View className="flex-1 py-stack">
                <Text>{item.name}</Text>
                <Text variant="caption">{TYPE_NAME[item.type]}</Text>
              </View>
              <View className={added ? "rounded-full bg-primary px-3 py-1.5" : "rounded-full bg-secondary px-3 py-1.5"}>
                <Text className={added ? "text-[13px] font-semibold text-primary-foreground" : "text-[13px] font-semibold"}>
                  {added ? "On map" : "Add"}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </KeyboardAvoidingView>
  );
}
