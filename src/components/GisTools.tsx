import { FieldTools, type FieldProps } from "./FieldTools";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import {
  dms,
  drawingData,
  perimeter,
  project,
  utmZone,
  type Bookmark,
  type Bounds,
  type View,
} from "@/lib/gis";
import {
  drawingSummary,
  formatDistance,
  pathLength,
  polygonArea,
  type Drawing,
} from "@/lib/measure";
import { exportData, exportImage } from "@/lib/exports";
import type { OverlayLayer } from "@/lib/map-layers";
import { LayerData } from "./LayerData";

function Coordinates({ view, go }: { view: View; go: (v: View) => void }) {
  const longitude = ((((view.lng + 180) % 360) + 360) % 360) - 180;
  const [point, setPoint] = useState({ lat: view.lat, lng: longitude });
  const [utm, setUtm] = useState(false);
  const [zone, setZone] = useState(utmZone(point.lat, point.lng) ?? 1);
  const [south, setSouth] = useState(point.lat < 0);
  const [pair, setPair] = useState([longitude.toFixed(6), point.lat.toFixed(6)]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function convert(jump: boolean) {
    setBusy(true);
    setError("");
    try {
      const input: [number, number] = [Number(pair[0]), Number(pair[1])];
      if (pair.some((v) => !v.trim()) || input.some((v) => !Number.isFinite(v)))
        throw new Error("Enter both coordinates.");
      if (
        utm &&
        (!Number.isInteger(zone) ||
          zone < 1 ||
          zone > 60 ||
          input[0] < 100000 ||
          input[0] > 900000 ||
          input[1] < 0 ||
          input[1] > 10000000)
      )
        throw new Error("Check the UTM zone (1–60), easting and northing.");
      const [lng, lat] = utm ? await project(input, zone, south, true) : input;
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180)
        throw new Error("Latitude must be within ±90° and longitude within ±180°.");
      setPoint({ lat, lng });
      if (jump) {
        go({ lat, lng, zoom: Math.max(13, view.zoom) });
        return;
      }
      const next = utmZone(lat, lng);
      if (!utm && !next) throw new Error("UTM covers 80°S to 84°N.");
      if (utm) setPair([lng.toFixed(6), lat.toFixed(6)]);
      else if (next) {
        setZone(next);
        setSouth(lat < 0);
        setPair((await project(input, next, lat < 0)).map((n) => n.toFixed(2)));
      }
      setUtm(!utm);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Coordinate conversion failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-3">
      <p>WGS84 · Starts at the map centre</p>
      <p className="font-mono">
        {dms(point.lat, true)} · {dms(point.lng, false)}
      </p>
      <fieldset disabled={busy} className="grid grid-cols-2 gap-3">
        {utm && (
          <>
            <label>
              UTM zone
              <input
                type="number"
                min={1}
                max={60}
                value={zone}
                onChange={(e) => setZone(Number(e.target.value))}
              />
            </label>
            <label>
              Hemisphere
              <select value={south ? "S" : "N"} onChange={(e) => setSouth(e.target.value === "S")}>
                <option value="N">North</option>
                <option value="S">South</option>
              </select>
            </label>
          </>
        )}
        {(utm ? [0, 1] : [1, 0]).map((i) => (
          <label key={i}>
            {(utm ? ["Easting (m)", "Northing (m)"] : ["Longitude", "Latitude"])[i]}
            <input
              type="number"
              step="any"
              value={pair[i]}
              onChange={(e) => setPair(pair.map((v, j) => (j === i ? e.target.value : v)))}
            />
          </label>
        ))}
        <button onClick={() => void convert(false)}>Convert to {utm ? "degrees" : "UTM"}</button>
        <button className="primary" onClick={() => void convert(true)}>
          Go to point
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export type Tool =
  "Field tools" | "Coordinates" | "Bookmarks" | "Measurements" | "Export" | "Attributes";
interface Props {
  field: FieldProps;
  tool: Tool;
  view: View;
  bookmarks: Bookmark[];
  update: (items: Bookmark[]) => void;
  drawings: Drawing[];
  layer: OverlayLayer | undefined;
  close: () => void;
  go: (view: View, marker: boolean) => void;
  zoom: (bounds: Bounds) => void;
}

export function GisTools({
  field,
  tool,
  view,
  bookmarks,
  update,
  drawings,
  layer,
  close,
  go,
  zoom,
}: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not capture all layers. Try Print instead.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="gis-backdrop fixed inset-0 z-[1600] bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="dark gis-tools gis-modal fixed left-1/2 top-1/2 z-[1610] grid max-h-[90dvh] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 gap-4 overflow-auto rounded-xl border bg-card p-4 text-sm text-foreground shadow-xl sm:p-6"
          style={tool === "Attributes" ? { maxWidth: "60rem" } : undefined}
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="min-w-0 break-words text-lg font-semibold">
              {tool}
              {layer ? " · " + layer.name : ""}
            </Dialog.Title>
            <Dialog.Close aria-label="Close tools">
              <X size={18} />
            </Dialog.Close>
          </div>
          {tool === "Field tools" && <FieldTools {...field} view={view} drawings={drawings} />}
          {tool === "Attributes" && layer && (
            <LayerData layer={layer} zoom={zoom} drawings={drawings} />
          )}
          {tool === "Coordinates" && <Coordinates view={view} go={(v) => go(v, true)} />}
          {tool === "Bookmarks" && (
            <>
              <p>Save the current view with this map. Bookmarks are included when you share it.</p>
              <form
                className="flex min-w-0 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) {
                    update([...bookmarks, { ...view, name: name.trim() }]);
                    setName("");
                  }
                }}
              >
                <input
                  aria-label="Bookmark name"
                  placeholder="Bookmark name"
                  value={name}
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                />
                <button disabled={!name.trim()} className="primary">
                  Add
                </button>
              </form>
              {bookmarks.map((b, i) => (
                <div className="flex min-w-0 justify-between gap-2" key={i}>
                  <button className="min-w-0 break-all" onClick={() => go(b, false)}>
                    {b.name} · z{b.zoom}
                  </button>
                  <button
                    aria-label={"Remove " + b.name}
                    onClick={() => update(bookmarks.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </>
          )}
          {tool === "Measurements" && (
            <>
              <p>
                Use Distance or Area to draw on the map. Measurements use a spherical Earth
                approximation.
              </p>
              {drawings
                .filter((d) => d.kind !== "note")
                .map((d, i) => (
                  <div key={d.id} className="rounded border p-3">
                    <strong>
                      {i + 1}. {drawingSummary(d)}
                    </strong>
                    {d.kind === "area" ? (
                      <p>
                        {(polygonArea(d.points) / 10000).toFixed(3)} ha ·{" "}
                        {(polygonArea(d.points) / 4046.8564224).toFixed(3)} acres · Perimeter{" "}
                        {formatDistance(perimeter(d.points))}
                      </p>
                    ) : (
                      <p>
                        {(pathLength(d.points) / 1609.344).toFixed(3)} miles · {d.points.length - 1}{" "}
                        segments
                      </p>
                    )}
                  </div>
                ))}
            </>
          )}
          {tool === "Export" && (
            <>
              <p>
                Export the current view. Check for missing tiles and visible location markers and
                GPS tracks before sharing.
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => window.print()}>Print / Save PDF</button>
                <button disabled={busy} onClick={() => void save(exportImage)}>
                  Download PNG
                </button>
              </div>
              <p>
                Drawings and notes ({drawings.length}) · For layer data, open Attributes beside the
                layer.
              </p>
              <div className="flex gap-2">
                {[false, true].map((kml) => (
                  <button
                    key={String(kml)}
                    disabled={busy || !drawings.length}
                    onClick={() =>
                      void save(() => exportData(drawingData(drawings), "drawings", kml))
                    }
                  >
                    {kml ? "KML" : "GeoJSON"}
                  </button>
                ))}
              </div>
              {busy && <p role="status">Preparing download…</p>}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
