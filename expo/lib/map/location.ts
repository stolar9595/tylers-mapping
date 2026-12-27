import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

import type { LatLng } from "./geo";

type LocationModule = typeof import("expo-location");

// The location module arrives with the next build of the phone app; until then the button says so.
const Location: LocationModule | null =
  Platform.OS === "web" || requireOptionalNativeModule("ExpoLocation") ? (require("expo-location") as LocationModule) : null;

export const locationAvailable = Location !== null;

export type LocationResult = { ok: true; at: LatLng } | { ok: false; reason: "unavailable" | "denied" | "failed" };

/** Asks for permission when needed, then reads where the phone is. */
export async function locate(): Promise<LocationResult> {
  if (!Location) return { ok: false, reason: "unavailable" };
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { ok: false, reason: "denied" };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { ok: true, at: [pos.coords.latitude, pos.coords.longitude] };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function hasLocationPermission(): Promise<boolean> {
  if (!Location) return false;
  try {
    return (await Location.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}
