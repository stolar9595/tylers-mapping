import type { SFSymbol } from "expo-symbols";

export interface AppTab {
  name: string;
  title: string;
  sf: { default: SFSymbol; selected: SFSymbol };
  md: string;
  web: string;
}

/** The app's three places, defined once for the phone tab bar and the web one. */
export const tabs: AppTab[] = [
  { name: "index", title: "Map", sf: { default: "map", selected: "map.fill" }, md: "map", web: "map" },
  { name: "layers", title: "Layers", sf: { default: "square.3.layers.3d", selected: "square.3.layers.3d" }, md: "layers", web: "layers" },
  { name: "saved", title: "Saved", sf: { default: "bookmark", selected: "bookmark.fill" }, md: "bookmark", web: "bookmark" },
];
