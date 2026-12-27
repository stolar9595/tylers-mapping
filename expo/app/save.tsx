import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { collectionsOf, useMapStore } from "@/lib/map/store";

export default function SaveMapScreen() {
  const insets = useSafeAreaInsets();
  const { state, saveCurrent } = useMapStore();
  const { show } = useToast();
  const current = state.saved.find((m) => m.id === state.currentMapId);
  const [name, setName] = useState(current && !current.example ? current.name : "");
  const [collection, setCollection] = useState<string | null>(current?.collection ?? null);
  const [fresh, setFresh] = useState("");
  const collections = collectionsOf(state.saved);
  const shown = state.layers.filter((l) => l.visible).length;

  const save = () => {
    const title = name.trim() || `Map from ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
    saveCurrent(title, fresh.trim().slice(0, 60) || collection);
    success();
    router.back();
    show({ message: `${title} saved`, symbol: "checkmark.circle.fill" });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { padding: 20, paddingBottom: insets.bottom + 32, gap: 32 }]}
      >
        <View className="gap-stack">
          <Input placeholder="Name this map" accessibilityLabel="Map name" value={name} onChangeText={setName} returnKeyType="done" />
          <Text variant="caption">
            Keeps this view, the basemap, {shown} visible {shown === 1 ? "layer" : "layers"} and {state.drawings.length}{" "}
            {state.drawings.length === 1 ? "drawing" : "drawings"}.
          </Text>
        </View>

        <View className="gap-item">
          <Text className="font-semibold">Collection</Text>
          <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
            {[null, ...collections].map((c) => {
              const selected = !fresh.trim() && collection === c;
              return (
                <Pressable
                  key={c ?? "none"}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setFresh("");
                    setCollection(c);
                  }}
                  className={
                    selected
                      ? "min-h-[44px] justify-center rounded-full bg-primary px-4"
                      : "min-h-[44px] justify-center rounded-full bg-secondary px-4 active:opacity-70"
                  }
                >
                  <Text className={selected ? "font-semibold text-primary-foreground" : undefined}>{c ?? "None"}</Text>
                </Pressable>
              );
            })}
          </View>
          <Input placeholder="Or start a new collection" accessibilityLabel="New collection" value={fresh} onChangeText={setFresh} />
        </View>

        <Button onPress={save} className="min-h-[52px]">
          Save map
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
