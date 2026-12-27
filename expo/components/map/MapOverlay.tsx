import { memo, useMemo } from "react";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";

import { DRAWING_COLOR, drawingLabel, LOCATION_COLOR, latToY, lngToX, type Drawing, type LatLng } from "@/lib/map/geo";
import type { MapLayer } from "@/lib/map/sources";
import { projectFeatures, type Feature, type MapView } from "@/lib/map/vector";

export interface VectorData {
  layer: MapLayer;
  features: Feature[];
}

export interface Draft {
  kind: "line" | "area";
  points: LatLng[];
}

interface Props {
  view: MapView;
  width: number;
  height: number;
  pad: number;
  vectors: VectorData[];
  drawings: Drawing[];
  draft: Draft | null;
  location: LatLng | null;
}

const INK = "#0f172a";

function Label({ x, y, text }: { x: number; y: number; text: string }) {
  if (!text) return null;
  const common = { x, y, fontSize: 12, fontWeight: "700" as const, textAnchor: "middle" as const };
  return (
    <>
      <SvgText {...common} stroke="#ffffff" strokeWidth={3.5} strokeLinejoin="round" fill="#ffffff">
        {text}
      </SvgText>
      <SvgText {...common} fill={INK}>
        {text}
      </SvgText>
    </>
  );
}

/** Everything the app draws over the tiles for one view: layer shapes, the person's drawings and where they are. */
export const MapOverlay = memo(function MapOverlay({ view, width, height, pad, vectors, drawings, draft, location }: Props) {
  const ws = 256 * Math.pow(2, view.zoom);
  const cx = lngToX(view.lng);
  const cy = latToY(view.lat);
  const pt = (p: LatLng): [number, number] => [
    (lngToX(p[1]) - cx) * ws + width / 2 + pad,
    (latToY(p[0]) - cy) * ws + height / 2 + pad,
  ];
  const line = (points: LatLng[], close: boolean) =>
    points.map((p, i) => `${i ? "L" : "M"}${pt(p).map((n) => n.toFixed(1)).join(" ")}`).join("") + (close ? "Z" : "");

  const shapes = useMemo(
    () => vectors.map((v) => ({ layer: v.layer, ...projectFeatures(v.features, view, width, height, pad, pad) })),
    [vectors, view, width, height, pad],
  );

  return (
    <Svg width={width + pad * 2} height={height + pad * 2}>
      {shapes.map(({ layer, areas, lines, points }) => (
        <G key={layer.id} opacity={layer.opacity}>
          {areas ? <Path d={areas} fill={layer.color} fillOpacity={0.22} fillRule="evenodd" stroke={layer.color} strokeWidth={1.5} /> : null}
          {lines ? <Path d={lines} fill="none" stroke={layer.color} strokeWidth={2} strokeLinejoin="round" /> : null}
          {points.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={5} fill={layer.color} stroke="#ffffff" strokeWidth={1.5} />
          ))}
        </G>
      ))}

      {drawings.map((d) => {
        const color = d.color ?? DRAWING_COLOR;
        const label = d.showLabel === false ? "" : drawingLabel(d);
        if (d.kind === "note") {
          const [x, y] = pt(d.points[0]!);
          return (
            <G key={d.id}>
              <Circle cx={x} cy={y} r={9} fill={color} stroke={INK} strokeWidth={2} />
              <Circle cx={x} cy={y} r={3} fill={INK} />
              <Label x={x} y={y - 16} text={label} />
            </G>
          );
        }
        const path = line(d.points, d.kind === "area");
        const xs = d.points.map((p) => pt(p));
        const mid =
          d.kind === "area"
            ? [xs.reduce((s, p) => s + p[0], 0) / xs.length, xs.reduce((s, p) => s + p[1], 0) / xs.length]
            : xs[Math.floor(xs.length / 2)]!;
        return (
          <G key={d.id}>
            <Path d={path} fill="none" stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
            <Path
              d={path}
              fill={d.kind === "area" ? color : "none"}
              fillOpacity={0.22}
              stroke={color}
              strokeWidth={3.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <Label x={mid[0]!} y={mid[1]! - 10} text={label} />
          </G>
        );
      })}

      {draft && draft.points.length > 0 ? (
        <G>
          <Path d={line(draft.points, false)} fill="none" stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
          <Path
            d={line(draft.points, draft.kind === "area" && draft.points.length > 2)}
            fill={draft.kind === "area" ? DRAWING_COLOR : "none"}
            fillOpacity={0.18}
            stroke={DRAWING_COLOR}
            strokeWidth={3.5}
            strokeDasharray="8 6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {draft.points.map((p, i) => {
            const [x, y] = pt(p);
            return <Circle key={i} cx={x} cy={y} r={6} fill="#ffffff" stroke={INK} strokeWidth={2.5} />;
          })}
        </G>
      ) : null}

      {location ? (
        <G>
          <Circle cx={pt(location)[0]} cy={pt(location)[1]} r={18} fill={LOCATION_COLOR} fillOpacity={0.18} />
          <Circle cx={pt(location)[0]} cy={pt(location)[1]} r={8} fill={LOCATION_COLOR} stroke="#ffffff" strokeWidth={3} />
        </G>
      ) : null}
    </Svg>
  );
});
