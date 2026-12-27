import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** A row of colour dots; the chosen one wears a ring. */
export function Swatches({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  const theme = useThemeColors();
  return (
    <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
      {colors.map((c) => {
        const selected = c.toLowerCase() === value.toLowerCase();
        return (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Colour ${c}`}
            onPress={() => onChange(c)}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:opacity-70"
            style={selected ? { borderWidth: 2.5, borderColor: theme.foreground } : undefined}
          >
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c }} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="px-margin pb-stack pt-group text-[22px] font-bold">
      {children}
    </Text>
  );
}

/** A small round icon button with a 44-point touch area. */
export function RowIcon({ sf, android, label, onPress, destructive }: { sf: string; android?: string; label: string; onPress: () => void; destructive?: boolean }) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
    >
      <SymbolView
        {...symbolProps(sf as never, android ? { android: android as never } : {})}
        size={20}
        tintColor={destructive ? theme.destructive : theme.mutedForeground}
      />
    </Pressable>
  );
}

export function timeAgo(then: number, now = Date.now()): string {
  const days = Math.floor((now - then) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "a month ago" : `${months} months ago`;
}
