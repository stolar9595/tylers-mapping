import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { success } from "@/lib/haptics";
import { ApiError } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { collectionsOf, useMapStore } from "@/lib/map/store";

export default function SaveMapScreen() {
  const insets = useSafeAreaInsets();
  const { state, saved, mapsStatus, saveCurrent } = useMapStore();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { show } = useToast();
  const current = saved.find((m) => m.id === state.currentMapId);
  const [name, setName] = useState(current?.name ?? "");
  const [collection, setCollection] = useState<string | null>(current?.collection ?? null);
  const [fresh, setFresh] = useState("");
  const collections = collectionsOf(saved);
  const shown = state.layers.filter((l) => l.visible).length;

  const save = async () => {
    const title = (name.trim() || `Map from ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}`).slice(0, 120);
    setBusy(true);
    setFailed(null);
    try {
      await saveCurrent(title, fresh.trim().slice(0, 60) || collection);
    } catch (e) {
      setBusy(false);
      setFailed(
        e instanceof ApiError && e.status === 400
          ? "One of this map's layers can't be saved to your account. Remove the layer you added last and try again."
          : "Couldn't save the map. Check your connection and try again.",
      );
      return;
    }
    success();
    router.back();
    show({ message: `${title} saved`, symbol: "checkmark.circle.fill" });
  };

  if (mapsStatus === "signed-out" || mapsStatus === "unavailable") {
    return (
      <View style={[readable, { padding: 20, gap: 16 }]}>
        <Text className="text-muted-foreground">
          {mapsStatus === "unavailable"
            ? "Saving isn't available in this preview."
            : "Sign in to save this map to your account. It will also appear on the Tylers Mapping website."}
        </Text>
        {mapsStatus === "signed-out" ? (
          <Button className="min-h-[52px]" onPress={() => router.push("/sign-in")}>
            Sign in
          </Button>
        ) : null}
      </View>
    );
  }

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

        {failed ? (
          <Text accessibilityLiveRegion="polite" className="text-destructive">
            {failed}
          </Text>
        ) : null}
        <Button onPress={save} disabled={busy} className="min-h-[52px]">
          {busy ? "Saving…" : current ? "Save changes" : "Save map"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
