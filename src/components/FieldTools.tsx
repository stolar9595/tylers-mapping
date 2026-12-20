import { useState } from "react";
import type { useTrack } from "@/hooks/useTrack";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { elevationProfile } from "@/lib/elevation.functions";
import { formatDistance, pathLength, type Drawing } from "@/lib/measure";
import { imagery, sampleLine } from "@/lib/field";
import { exportData } from "@/lib/exports";
import { drawingData, type View } from "@/lib/gis";
import type { OverlayLayer } from "@/lib/map-layers";

export interface FieldProps {
  track: ReturnType<typeof useTrack>;
  overlays: OverlayLayer[];
  addImage: (layer: OverlayLayer) => void;
}
export function FieldTools({
  track,
  overlays,
  addImage,
  drawings,
  view,
}: { drawings: Drawing[]; view: View } & FieldProps) {
  const [date, setDate] = useState(new Date(Date.now() - 86400000).toISOString().slice(0, 10));
  const [message, setMessage] = useState("");
  const line: Drawing = { kind: "line", points: track.points, id: "gps" };
  const lines = drawings.filter((d) => d.kind === "line");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState<number[]>([]);
  const [problem, setProblem] = useState("");
  const request = useServerFn(elevationProfile);
  const selected = lines.find((d) => d.id === choice);
  async function load() {
    if (!selected || busy) return;
    setProfile([]);
    setProblem("");
    setBusy(true);
    try {
      sampleLine(selected.points);
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in as a map administrator to request elevation.");
      if (
        !window.confirm(
          "Send 32 sampled locations to Esri for a potentially billable elevation profile?",
        )
      )
        return;
      setProfile(await request({ data: selected.points }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Elevation request failed.");
    } finally {
      setBusy(false);
    }
  }
  const low = Math.min(...profile),
    high = Math.max(...profile);
  return (
    <>
      <section className="grid gap-2">
        <h3 className="font-semibold">
          GPS track · {track.points.length} {track.points.length === 1 ? "fix" : "fixes"} ·{" "}
          {formatDistance(pathLength(track.points))}
        </h3>
        <p>
          Keep this tab open and the screen awake. Tracks stay in memory and are lost on reload.
          Export before leaving.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="primary" onClick={track.active ? track.stop : track.start}>
            {track.active ? "Stop GPS" : track.points.length ? "Resume GPS" : "Start GPS"}
          </button>
          <button
            disabled={track.points.length < 2}
            onClick={() => void exportData(drawingData([line]), "gps-track", false)}
          >
            Export track
          </button>
          <button
            disabled={!track.points.length}
            onClick={() => {
              if (window.confirm("Discard the recorded track?")) track.clear();
            }}
          >
            Discard
          </button>
        </div>
        {track.error && <p role="alert">{track.error}</p>}
      </section>
      <section className="grid gap-2 border-t pt-3">
        <h3 className="font-semibold">Elevation profile · ArcGIS</h3>
        <p>
          Draw a distance line under 49 km. Each request sends 32 locations to Esri and may incur
          charges. Only admins can request profiles. Heights disappear when you close this panel.
        </p>
        <select
          aria-label="Elevation line"
          disabled={busy}
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            setProfile([]);
            setProblem("");
          }}
        >
          <option value="">Choose a drawn line</option>
          {lines.map((d, i) => (
            <option key={d.id} value={d.id}>
              Line {i + 1} · {formatDistance(pathLength(d.points))}
            </option>
          ))}
        </select>
        <button disabled={!selected || busy || profile.length > 0} onClick={() => void load()}>
          {busy ? "Requesting…" : profile.length ? "Profile loaded" : "Request elevation"}
        </button>
        {problem && <p role="alert">{problem}</p>}
        {profile.length > 0 && (
          <figure>
            <svg
              role="img"
              aria-label="Elevation along line, start to finish"
              viewBox="0 0 320 100"
              className="w-full rounded bg-muted"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                points={profile
                  .map((v, i) =>
                    [
                      5 + (310 * i) / (profile.length - 1),
                      high === low ? 50 : 94 - (88 * (v - low)) / (high - low),
                    ].join(","),
                  )
                  .join(" ")}
              />
            </svg>
            <figcaption>
              Low {low} m · High {high} m above mean sea level · Esri
            </figcaption>
          </figure>
        )}
      </section>
      <section className="grid gap-2 border-t pt-3">
        <h3 className="font-semibold">Historical imagery · NASA Terra</h3>
        <p>Daily true colour imagery through zoom 9. Cloud cover and gaps are possible.</p>
        <input
          aria-label="Imagery date"
          type="date"
          min="2000-02-24"
          max={new Date().toISOString().slice(0, 10)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button
          onClick={() => {
            try {
              const layer = imagery(date);
              if (overlays.some((o) => o.id === layer.id)) {
                setMessage("That date is already in Layers.");
                return;
              }
              addImage(layer);
            } catch {
              setMessage("Choose a valid date from 24 February 2000 onward.");
            }
          }}
        >
          Add imagery
        </button>
      </section>
      <section className="grid gap-2 border-t pt-3">
        <h3 className="font-semibold">Offline field map</h3>
        <p>
          Download an interactive HTML file with visible device datasets, their attributes and saved
          drawings. Open it in a browser without internet. No online tiles or GPS track are
          included.
        </p>
        <button
          onClick={() =>
            void import("@/lib/offline")
              .then((m) => m.offlineMap(overlays, drawings, view))
              .catch((e) => setMessage(e.message))
          }
        >
          Download offline map
        </button>
      </section>
      {message && <p role="status">{message}</p>}
    </>
  );
}
