import { router, useLocalSearchParams } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Swatches } from "@/components/map/parts";
import { Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { DRAWING_COLOR, DRAWING_COLORS, drawingSummary, formatCoords, type Drawing } from "@/lib/map/geo";
import { useMapStore } from "@/lib/map/store";

const KIND = { note: "Pin", line: "Distance", area: "Area" } as const;

export default function DrawingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { state, update, flyTo } = useMapStore();
  const { show } = useToast();
  const drawing = state.drawings.find((d) => d.id === id);
  if (!drawing) return <View />;

  const change = (patch: Partial<Drawing>) =>
    update((s) => ({ ...s, drawings: s.drawings.map((d) => (d.id === drawing.id ? { ...d, ...patch } : d)) }));
  const first = drawing.points[0]!;

  const remove = () => {
    const before = state.drawings;
    update((s) => ({ ...s, drawings: s.drawings.filter((d) => d.id !== drawing.id) }));
    router.back();
    show({ message: "Drawing deleted", action: { label: "Undo", onPress: () => update((s) => ({ ...s, drawings: before })) } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { padding: 20, paddingBottom: insets.bottom + 32, gap: 32 }]}
      >
        <View className="gap-inline">
          <Text variant="caption">{KIND[drawing.kind]}</Text>
          <Text
            className="text-[34px] font-bold leading-[41px]"
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {drawing.kind === "note" ? formatCoords(first[0], first[1]) : drawingSummary(drawing)}
          </Text>
        </View>

        <View className="gap-item">
          <Input
            placeholder={drawing.kind === "note" ? "Pin text" : "Title"}
            accessibilityLabel="Title"
            value={drawing.label ?? ""}
            onChangeText={(label) => change({ label })}
            returnKeyType="done"
          />
          <Input
            placeholder="Notes"
            accessibilityLabel="Notes"
            value={drawing.note ?? ""}
            onChangeText={(note) => change({ note })}
            multiline
            className="min-h-[96px]"
            textAlignVertical="top"
          />
        </View>

        <View className="gap-stack">
          <Text className="font-semibold">Colour</Text>
          <Swatches colors={DRAWING_COLORS} value={drawing.color ?? DRAWING_COLOR} onChange={(color) => change({ color })} />
        </View>

        <Toggle label="Show label on map" value={drawing.showLabel !== false} onChange={(showLabel) => change({ showLabel })} />

        <View className="gap-item">
          <Button
            onPress={() => {
              flyTo({ lat: first[0], lng: first[1], zoom: Math.max(state.view.zoom, 13) });
              router.dismissTo("/");
            }}
          >
            Show on map
          </Button>
          <Button variant="ghost" onPress={remove}>
            Delete drawing
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
