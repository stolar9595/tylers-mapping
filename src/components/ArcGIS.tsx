import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  discover,
  fields,
  legend,
  servicePath,
  searchItems,
  whereClause,
  type ArcChoice,
  type ArcFilter,
} from "@/lib/arcgis";
import type { OverlayLayer } from "@/lib/map-layers";

const input = "w-full min-w-0 rounded border border-input bg-background p-2 text-xs";
const button =
  "rounded bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50";
const settings = { retry: false, staleTime: 300000 };

export function ArcPicker({
  source,
  overlays,
  add,
}: {
  source: string;
  overlays: OverlayLayer[];
  add: (choices: ArcChoice[]) => void;
}) {
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const query = useQuery({
    ...settings,
    queryKey: ["arc-service", source],
    enabled: started,
    queryFn: ({ signal }) => discover(source, signal),
  });
  if (!started || !query.data)
    return (
      <div className="space-y-2">
        {query.error && (
          <p role="alert" className="text-xs">
            {query.error.message}
          </p>
        )}
        <button
          type="button"
          className={button}
          disabled={query.isFetching}
          onClick={() => {
            if (started) void query.refetch();
            else setStarted(true);
          }}
        >
          {query.isFetching ? "Inspecting…" : started ? "Retry inspection" : "Inspect service"}
        </button>
      </div>
    );
  const { title, description, choices } = query.data;
  const available = choices.filter((c) => !overlays.some((o) => o.url === c.url));
  const picked = available.filter((c) => selected.includes(c.url));
  return (
    <section className="space-y-2 text-xs break-words">
      <strong>{title}</strong>
      {description && <p className="text-muted-foreground">{description}</p>}
      <div className="max-h-56 overflow-auto divide-y">
        {choices.map((c, i) => {
          const added = !available.includes(c);
          return (
            <label key={i} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                disabled={added}
                checked={added || selected.includes(c.url)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked ? [...selected, c.url] : selected.filter((x) => x !== c.url),
                  )
                }
              />
              {c.name}
              {added ? " (added)" : ""}
            </label>
          );
        })}
      </div>
      <button
        type="button"
        className={button}
        disabled={!picked.length}
        onClick={() => add(picked)}
      >
        Add selected ({picked.length})
      </button>
    </section>
  );
}

export function ArcTools({
  layer,
  change,
}: {
  layer: OverlayLayer;
  change: (filter: ArcFilter | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const path = servicePath(layer.url ?? "");
  if (!path || !layer.type.startsWith("esri-")) return null;
  return (
    <div className="mt-1 space-y-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        className="py-1 text-primary underline"
        onClick={() => setOpen(!open)}
      >
        Legend and filters{layer.arcFilter ? " • Filtered" : ""}
      </button>
      {open && <Details layer={layer} root={path.root} id={path.id} change={change} />}
    </div>
  );
}

function Details({
  layer,
  root,
  id,
  change,
}: {
  layer: OverlayLayer;
  root: string;
  id: number | null;
  change: (filter: ArcFilter | null) => void;
}) {
  const url = root + "/" + id;
  const [field, setField] = useState(layer.arcFilter?.field ?? "");
  const [op, setOp] = useState<ArcFilter["op"]>(layer.arcFilter?.op ?? "=");
  const [value, setValue] = useState(String(layer.arcFilter?.value ?? ""));
  const info = useQuery({
    ...settings,
    queryKey: ["arc-fields", url],
    enabled: id !== null,
    queryFn: ({ signal }) => fields(url, signal),
  });
  const symbols = useQuery({
    ...settings,
    queryKey: ["arc-legend", root],
    enabled: layer.type === "esri-dynamic",
    queryFn: ({ signal }) => legend(root, signal),
  });
  const entries = symbols.data?.filter((l) => id === null || l.layerId === id);
  const active = info.data?.find((f) => f.name === field);
  const numeric = active && active.type !== "esriFieldTypeString";
  return (
    <div className="space-y-2 rounded-md border p-2">
      {layer.type === "esri-feature" ? (
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: layer.color }} />
          {layer.name}
        </div>
      ) : symbols.isLoading ? (
        <p>Loading legend…</p>
      ) : !entries?.length ? (
        <p>Legend unavailable.</p>
      ) : (
        entries.map((l) => (
          <div key={l.layerId}>
            {l.legend.map((symbol, i) => (
              <div key={i} className="flex items-center gap-2 py-1">
                <img
                  className="max-h-8 max-w-12"
                  alt=""
                  src={"data:image/png;base64," + symbol.imageData}
                />
                {symbol.label || l.layerName}
              </div>
            ))}
          </div>
        ))
      )}
      {layer.arcFilter && (
        <p className="break-all">
          {whereClause(layer.arcFilter)}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              change(null);
              setValue("");
            }}
          >
            Clear filter
          </button>
        </p>
      )}
      {id === null ? (
        <p>Choose a sublayer to filter.</p>
      ) : info.isLoading ? (
        <p>Loading fields…</p>
      ) : info.isError ? (
        <button type="button" className="underline" onClick={() => void info.refetch()}>
          Fields unavailable. Retry
        </button>
      ) : !info.data?.length ? (
        <p>No supported filter fields.</p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (active && value.trim() && (!numeric || Number.isFinite(Number(value))))
              change({ field, op, value: numeric ? Number(value) : value });
          }}
        >
          <select
            className={input}
            aria-label="Filter field"
            value={field}
            onChange={(e) => {
              setField(e.target.value);
              setValue("");
              setOp("=");
            }}
          >
            <option value="">Choose an attribute</option>
            {info.data.map((f) => (
              <option key={f.name} value={f.name}>
                {f.alias || f.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1">
            <select
              className={input + " max-w-20"}
              aria-label="Comparison"
              value={op}
              onChange={(e) => setOp(e.target.value as ArcFilter["op"])}
            >
              {["=", "<>", ">", "<", ">=", "<="].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <input
              className={input}
              aria-label="Filter value"
              required
              maxLength={256}
              placeholder="Value"
              value={value}
              type={numeric ? "number" : "text"}
              step="any"
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <button className={button} disabled={!active || !value.trim()}>
            Apply filter
          </button>
        </form>
      )}
    </div>
  );
}

export function ArcSearch({ choose }: { choose: (id: string) => void }) {
  const [term, setTerm] = useState("");
  const [submitted, setSubmitted] = useState("");
  const results = useQuery({
    ...settings,
    queryKey: ["arc-search", submitted],
    enabled: !!submitted,
    queryFn: ({ signal }) => searchItems(submitted, signal),
  });
  return (
    <details className="text-xs">
      <summary className="cursor-pointer py-2 font-semibold text-primary">
        Search ArcGIS Online
      </summary>
      <form
        className="flex gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          if (term.trim() === submitted) void results.refetch();
          else setSubmitted(term.trim());
        }}
      >
        <input
          className={input}
          value={term}
          maxLength={100}
          aria-label="Public dataset keywords"
          placeholder="e.g. Alberta lakes"
          onChange={(e) => setTerm(e.target.value)}
        />
        <button className={button} disabled={!term.trim() || results.isFetching}>
          Search
        </button>
      </form>
      {results.isLoading && <p role="status">Searching public items…</p>}
      {results.error && <p role="alert">{results.error.message}</p>}
      {results.data?.length === 0 && <p>No public items found.</p>}
      <div className="max-h-56 space-y-1 overflow-auto">
        {results.data?.map((item) => (
          <button
            type="button"
            key={item.id}
            className="block w-full rounded border p-2 text-left break-words hover:bg-accent"
            onClick={() => choose(item.id)}
          >
            <strong>{item.title}</strong>
            <span className="block text-muted-foreground">
              {item.type} · {item.owner}
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}
