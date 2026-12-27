import { View, type ViewProps } from "react-native";

import { hairline, useAppColorScheme, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** A solid surface for controls that float over the map, where glass would let the map's detail fight the text. */
export function Floating({ className, style, ...props }: ViewProps) {
  const colors = useThemeColors();
  const dark = useAppColorScheme() === "dark";
  return (
    <View
      className={cn("rounded-card bg-card", className)}
      style={[
        { borderWidth: hairline, borderColor: colors.border },
        dark ? null : { boxShadow: `0 6px 18px ${colors.foreground}26, 0 1px 3px ${colors.foreground}1f` },
        style,
      ]}
      {...props}
    />
  );
}
