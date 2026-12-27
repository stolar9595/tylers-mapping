import { Image } from "expo-image";
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, View, type LayoutChangeEvent, type ViewInstance } from "react-native";
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { clamp, latToY, lngToX, MAX_ZOOM, MIN_ZOOM, TILE, xToLng, yToLat } from "@/lib/map/geo";
import { basemapSource, isRaster, tileUrl, type BasemapDef, type MapLayer, type RasterSource } from "@/lib/map/sources";
import type { FlyTarget } from "@/lib/map/store";
import type { MapView } from "@/lib/map/vector";
import { useThemeColors } from "@/lib/theme";

import { useWheelZoom } from "./useWheelZoom";

interface Camera {
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  z: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
}
interface TileView {
  cx: number;
  cy: number;
  z: number;
}

// Tile servers ask apps to say who they are; browsers set this themselves.
const HEADERS = Platform.OS === "web" ? undefined : { "User-Agent": "TylersMapping/1.0 (mobile app)" };

/** One zoom level of one source: tiles laid out around a fixed origin, moved and scaled by the camera. */
const TileSheet = memo(function TileSheet({
  source,
  Z,
  ox,
  oy,
  tiles,
  camera,
  opacity,
}: {
  source: RasterSource;
  Z: number;
  ox: number;
  oy: number;
  tiles: [number, number][];
  camera: Camera;
  opacity: number;
}) {
  const n = Math.pow(2, Z);
  const style = useAnimatedStyle(() => {
    const ws = TILE * Math.pow(2, camera.z.value);
    const s = Math.pow(2, camera.z.value - Z);
    // The sheet is one tile wide and scales about its centre; half a tile of shift puts the scale origin at its corner.
    const half = (TILE / 2) * (s - 1);
    return {
      opacity,
      transform: [
        { translateX: (ox / n - camera.cx.value) * ws + camera.w.value / 2 + half },
        { translateY: (oy / n - camera.cy.value) * ws + camera.h.value / 2 + half },
        { scale: s },
      ],
    };
  });
  return (
    <Animated.View
      collapsable={false}
      pointerEvents="none"
      style={[{ position: "absolute", left: 0, top: 0, width: TILE, height: TILE }, style]}
    >
      {tiles.map(([x, y]) => (
        <Image
          key={`${x}:${y}`}
          source={{ uri: tileUrl(source, ((x % n) + n) % n, y, Z), headers: HEADERS }}
          cachePolicy="memory-disk"
          transition={120}
          style={{ position: "absolute", left: (x - ox) * TILE, top: (y - oy) * TILE, width: TILE + 0.5, height: TILE + 0.5 }}
        />
      ))}
    </Animated.View>
  );
});

const RasterLayer = memo(function RasterLayer({
  source,
  maxNative,
  zOffset = 0,
  opacity = 1,
  tv,
  width,
  height,
  camera,
}: {
  source: RasterSource;
  maxNative: number;
  zOffset?: number;
  opacity?: number;
  tv: TileView;
  width: number;
  height: number;
  camera: Camera;
}) {
  const origin = useRef<{ Z: number; ox: number; oy: number } | null>(null);
  const Z = clamp(Math.round(tv.z) + zOffset, 0, maxNative);
  const n = Math.pow(2, Z);
  const tcx = tv.cx * n;
  const tcy = tv.cy * n;
  let o = origin.current;
  // A new sheet per zoom level, and again after a very long pan, keeps positions small enough to stay exact.
  if (!o || o.Z !== Z || Math.abs(tcx - o.ox) > 1500 || Math.abs(tcy - o.oy) > 1500) {
    o = origin.current = { Z, ox: Math.floor(tcx), oy: Math.floor(tcy) };
  }
  const scale = Math.pow(2, tv.z - Z);
  const hw = (width / 2 + TILE / 2) / (TILE * scale);
  const hh = (height / 2 + TILE / 2) / (TILE * scale);
  const tiles: [number, number][] = [];
  const x0 = Math.floor(tcx - hw);
  const x1 = Math.floor(tcx + hw);
  const y0 = Math.max(0, Math.floor(tcy - hh));
  const y1 = Math.min(n - 1, Math.floor(tcy + hh));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 80) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push([x, y]);
  }
  return (
    <TileSheet
      key={`${o.Z}:${o.ox}:${o.oy}`}
      source={source}
      Z={o.Z}
      ox={o.ox}
      oy={o.oy}
      tiles={tiles}
      camera={camera}
      opacity={opacity}
    />
  );
});

/** What the app draws itself (shapes, drawings, the location dot), following the camera between redraws. */
function OverlayHost({
  view,
  camera,
  width,
  height,
  pad,
  children,
}: {
  view: MapView;
  camera: Camera;
  width: number;
  height: number;
  pad: number;
  children: ReactNode;
}) {
  const x0 = lngToX(view.lng);
  const y0 = latToY(view.lat);
  const z0 = view.zoom;
  const style = useAnimatedStyle(() => {
    const ws = TILE * Math.pow(2, camera.z.value);
    return {
      transform: [
        { translateX: (x0 - camera.cx.value) * ws },
        { translateY: (y0 - camera.cy.value) * ws },
        { scale: Math.pow(2, camera.z.value - z0) },
      ],
    };
  });
  return (
    <Animated.View
      collapsable={false}
      pointerEvents="none"
      style={[{ position: "absolute", left: 0, top: 0, width, height }, style]}
    >
      <View style={{ position: "absolute", left: -pad, top: -pad, width: width + pad * 2, height: height + pad * 2 }}>
        {children}
      </View>
    </Animated.View>
  );
}

export interface MapCanvasProps {
  /** Where the map opens. Later moves go through `target`. */
  initialView: MapView;
  target: FlyTarget | null;
  basemap: BasemapDef;
  layers: MapLayer[];
  /** While tracing, a double tap adds two points instead of zooming. */
  tracing: boolean;
  onViewChange: (view: MapView) => void;
  onTap: (lat: number, lng: number) => void;
  /** Draws the app's own shapes for a view on a canvas `pad` points larger on every side. */
  renderOverlay: (view: MapView, width: number, height: number, pad: number) => ReactNode;
}

export function MapCanvas({ initialView, target, basemap, layers, tracing, onViewChange, onTap, renderOverlay }: MapCanvasProps) {
  const colors = useThemeColors();
  const cx = useSharedValue(lngToX(initialView.lng));
  const cy = useSharedValue(latToY(initialView.lat));
  const z = useSharedValue(initialView.zoom);
  const w = useSharedValue(0);
  const h = useSharedValue(0);
  const flung = useSharedValue(true);
  const camera = useRef<Camera>({ cx, cy, z, w, h }).current;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [tv, setTv] = useState<TileView>({ cx: cx.value, cy: cy.value, z: z.value });
  const [view, setView] = useState<MapView>(initialView);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const surface = useRef<ViewInstance>(null);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      w.value = width;
      h.value = height;
      setSize({ width, height });
    },
    [w, h],
  );

  const onCamera = useCallback(
    (x: number, y: number, zoom: number) => {
      setTv({ cx: x, cy: y, z: zoom });
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => {
        const next = { lat: yToLat(y), lng: xToLng(x), zoom };
        setView(next);
        onViewChange(next);
      }, 220);
    },
    [onViewChange],
  );
  useEffect(() => () => void (settle.current && clearTimeout(settle.current)), []);

  // Tell React about the camera only when it has moved far enough to need other tiles.
  useAnimatedReaction(
    () => {
      const qz = Math.round(z.value * 4) / 4;
      const ws = TILE * Math.pow(2, qz);
      return `${Math.round((cx.value * ws) / 96)}:${Math.round((cy.value * ws) / 96)}:${qz}`;
    },
    (key, previous) => {
      if (key !== previous) scheduleOnRN(onCamera, cx.value, cy.value, z.value);
    },
  );

  useEffect(() => {
    if (!target) return;
    const config = { duration: 500, easing: Easing.out(Easing.cubic) };
    cx.value = withTiming(lngToX(target.lng), config);
    cy.value = withTiming(latToY(target.lat), config);
    if (target.zoom != null) z.value = withTiming(clamp(target.zoom, MIN_ZOOM, MAX_ZOOM), config);
  }, [target, cx, cy, z]);

  const pan = usePanGesture({
    onBegin: () => {
      cancelAnimation(cx);
      cancelAnimation(cy);
      cancelAnimation(z);
      flung.value = true;
    },
    onUpdate: (e) => {
      const ws = TILE * Math.pow(2, z.value);
      cx.value = Math.min(1, Math.max(0, cx.value - e.changeX / ws));
      cy.value = Math.min(1, Math.max(0, cy.value - e.changeY / ws));
    },
    onDeactivate: (e) => {
      if (e.canceled || !flung.value) return;
      const ws = TILE * Math.pow(2, z.value);
      if (Math.abs(e.velocityX) + Math.abs(e.velocityY) < 200) return;
      cx.value = withDecay({ velocity: -e.velocityX / ws, deceleration: 0.996, clamp: [0, 1] });
      cy.value = withDecay({ velocity: -e.velocityY / ws, deceleration: 0.996, clamp: [0, 1] });
    },
  });

  const pinch = usePinchGesture({
    onActivate: () => {
      flung.value = false;
    },
    onUpdate: (e) => {
      const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z.value + Math.log2(e.scaleChange)));
      const ws0 = TILE * Math.pow(2, z.value);
      const ws1 = TILE * Math.pow(2, z1);
      const fx = e.focalX - w.value / 2;
      const fy = e.focalY - h.value / 2;
      // The place under the fingers stays under them.
      cx.value = Math.min(1, Math.max(0, cx.value + fx / ws0 - fx / ws1));
      cy.value = Math.min(1, Math.max(0, cy.value + fy / ws0 - fy / ws1));
      z.value = z1;
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    enabled: !tracing,
    onActivate: (e) => {
      const z1 = Math.min(MAX_ZOOM, Math.round(z.value) + 1);
      const ws0 = TILE * Math.pow(2, z.value);
      const ws1 = TILE * Math.pow(2, z1);
      const fx = e.x - w.value / 2;
      const fy = e.y - h.value / 2;
      const config = { duration: 260 };
      cx.value = withTiming(Math.min(1, Math.max(0, cx.value + fx / ws0 - fx / ws1)), config);
      cy.value = withTiming(Math.min(1, Math.max(0, cy.value + fy / ws0 - fy / ws1)), config);
      z.value = withTiming(z1, config);
    },
  });

  const reportTap = useCallback((x: number, y: number) => onTap(yToLat(y), xToLng(x)), [onTap]);
  const singleTap = useTapGesture({
    onActivate: (e) => {
      const ws = TILE * Math.pow(2, z.value);
      scheduleOnRN(reportTap, cx.value + (e.x - w.value / 2) / ws, cy.value + (e.y - h.value / 2) / ws);
    },
  });

  const taps = useExclusiveGestures(doubleTap, singleTap);
  const gesture = useSimultaneousGestures(pan, pinch, taps);

  useWheelZoom(surface, (deltaY, x, y) => {
    const z1 = clamp(z.value - deltaY * 0.0022, MIN_ZOOM, MAX_ZOOM);
    const ws0 = TILE * Math.pow(2, z.value);
    const ws1 = TILE * Math.pow(2, z1);
    const fx = x - w.value / 2;
    const fy = y - h.value / 2;
    cx.value = clamp(cx.value + fx / ws0 - fx / ws1, 0, 1);
    cy.value = clamp(cy.value + fy / ws0 - fy / ws1, 0, 1);
    z.value = z1;
  });

  const base = basemapSource(basemap);
  const baseMax = basemap.maxNativeZoom ?? basemap.maxZoom;
  const pad = Math.round(Math.max(size.width, size.height) / 2);

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={surface}
        collapsable={false}
        onLayout={onLayout}
        accessibilityLabel="Map. Drag to move, pinch to zoom."
        style={{ flex: 1, overflow: "hidden", backgroundColor: colors.muted }}
      >
        {size.width > 0 ? (
          <>
            {/* A coarse copy underneath, so zooming in or panning never shows bare ground while sharper tiles load. */}
            <RasterLayer source={base} maxNative={baseMax} zOffset={-2} tv={tv} width={size.width} height={size.height} camera={camera} />
            <RasterLayer key={basemap.id} source={base} maxNative={baseMax} tv={tv} width={size.width} height={size.height} camera={camera} />
            {layers
              .filter((l) => l.visible && isRaster(l))
              .map((l) => (
                <RasterLayer
                  key={l.id}
                  source={l.type === "esri-feature" ? { ...l, type: "esri-dynamic" } : l}
                  maxNative={l.maxZoom ?? (l.type === "tile" ? 18 : MAX_ZOOM)}
                  opacity={l.opacity}
                  tv={tv}
                  width={size.width}
                  height={size.height}
                  camera={camera}
                />
              ))}
            <OverlayHost
              key={`${view.lat}:${view.lng}:${view.zoom}`}
              view={view}
              camera={camera}
              width={size.width}
              height={size.height}
              pad={pad}
            >
              {renderOverlay(view, size.width, size.height, pad)}
            </OverlayHost>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}
