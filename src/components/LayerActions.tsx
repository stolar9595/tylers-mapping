import type { OverlayLayer } from "@/lib/map-layers";
import { useState } from "react";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";

export interface LayerActionsProps {
  move: (id: string, delta: 1 | -1) => void;
  style: (id: string, change: Partial<OverlayLayer>) => void;
  table: (id: string) => void;
  toggleGroup: (name: string, visible: boolean) => void;
}

export function LayerActions({
  layer,
  overlays,
  actions,
}: {
  layer: OverlayLayer;
  overlays: OverlayLayer[];
  actions: LayerActionsProps;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(layer.group ?? "");
  const vector = layer.type === "geojson" || layer.type === "esri-feature";
  const patch = (change: Partial<OverlayLayer>) => actions.style(layer.id, change);
  return (
    <>
      <div className="layer-actions flex flex-wrap items-center gap-1 text-xs">
        <button
          aria-label={"Move " + layer.name + " up"}
          disabled={layer === overlays.at(-1)}
          onClick={() => actions.move(layer.id, 1)}
        >
          <ArrowUp size={15} />
        </button>
        <button
          aria-label={"Move " + layer.name + " down"}
          disabled={layer === overlays[0]}
          onClick={() => actions.move(layer.id, -1)}
        >
          <ArrowDown size={15} />
        </button>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={14} /> Options
        </button>
        {(vector || layer.type === "esri-dynamic") && (
          <button onClick={() => actions.table(layer.id)}>Attributes</button>
        )}
      </div>
      {layer.group && (
        <div className="layer-actions flex flex-wrap text-xs">
          <button onClick={() => actions.toggleGroup(layer.group!, !layer.visible)}>
            {layer.visible ? "Hide" : "Show"} group · {layer.group}
          </button>
        </div>
      )}
      {open && (
        <div className="gis-tools mt-2 grid gap-2 rounded-lg border p-2 text-xs">
          {vector && (
            <>
              <label>
                Colour{" "}
                <input
                  type="color"
                  value={layer.color}
                  onChange={(e) => patch({ color: e.target.value })}
                />
              </label>
              <label>
                Stroke width · {layer.weight ?? 2}px
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={layer.weight ?? 2}
                  onChange={(e) => patch({ weight: Number(e.target.value) })}
                />
              </label>
              <label>
                Fill · {Math.round((layer.fillOpacity ?? 0.25) * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={layer.fillOpacity ?? 0.25}
                  onChange={(e) => patch({ fillOpacity: Number(e.target.value) })}
                />
              </label>
              <label>
                Point radius · {layer.radius ?? 5}px
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={layer.radius ?? 5}
                  onChange={(e) => patch({ radius: Number(e.target.value) })}
                />
              </label>
            </>
          )}
          <form
            className="flex min-w-0 gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              patch({ group: group.trim() });
            }}
          >
            <input
              aria-label="Group name"
              placeholder="Group name"
              maxLength={60}
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            />
            <button>{group.trim() ? "Group" : "Ungroup"}</button>
          </form>
        </div>
      )}
    </>
  );
}
