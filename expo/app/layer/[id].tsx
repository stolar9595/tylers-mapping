import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";

import { Swatches } from "@/components/map/parts";
import { SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { isRaster, type MapLayer } from "@/lib/map/sources";
import { useMapStore } from "@/lib/map/store";

const COLORS = ["#f43f5e", "#f59e0b", "#22c55e", "#38bdf8", "#a78bfa", "#fb7185", "#34d399", "#fbbf24"];
const STRENGTHS = [
  { label: "25%", value: "0.25" },
  { label: "50%", value: "0.5" },
  { label: "75%", value: "0.75" },
  { label: "100%", value: "1" },
];

export default function LayerSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, update } = useMapStore();
  const { show } = useToast();
  const layer = state.layers.find((l) => l.id === id);
  if (!layer) return <View />;

  const change = (patch: Partial<MapLayer>) =>
    update((s) => ({ ...s, layers: s.layers.map((l) => (l.id === layer.id ? { ...l, ...patch } : l)) }));
  const nearest = STRENGTHS.reduce((a, b) =>
    Math.abs(Number(b.value) - layer.opacity) < Math.abs(Number(a.value) - layer.opacity) ? b : a,
  ).value;

  const remove = () => {
    const before = state.layers;
    update((s) => ({ ...s, layers: s.layers.filter((l) => l.id !== layer.id) }));
    router.back();
    show({ message: `${layer.name} removed`, action: { label: "Undo", onPress: () => update((s) => ({ ...s, layers: before })) } });
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerClassName="gap-group p-margin pb-pause">
      <View className="gap-inline">
        <Text variant="subtitle">{layer.name}</Text>
        {layer.category ? <Text variant="caption">{layer.category}</Text> : null}
      </View>
      <Toggle label="Show on map" value={layer.visible} onChange={(visible) => change({ visible })} />
      <View className="gap-stack">
        <Text className="font-semibold">Strength</Text>
        <SegmentedControl options={STRENGTHS} value={nearest} onChange={(v) => change({ opacity: Number(v) })} />
      </View>
      {isRaster(layer) ? null : (
        <View className="gap-stack">
          <Text className="font-semibold">Colour</Text>
          <Swatches colors={COLORS} value={layer.color} onChange={(color) => change({ color })} />
        </View>
      )}
      <Button variant="ghost" onPress={remove}>
        Remove from map
      </Button>
    </ScrollView>
  );
}
