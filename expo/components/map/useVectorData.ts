import { useEffect, useMemo, useRef, useState } from "react";

import { isRaster, type MapLayer } from "@/lib/map/sources";
import { loadFeatures, type Feature, type MapView } from "@/lib/map/vector";

import type { VectorData } from "./MapOverlay";

/** Loads the shapes of every visible layer the app draws itself; `failed` names layers that could not be loaded. */
export function useVectorData(layers: MapLayer[], view: MapView, width: number, height: number) {
  const [data, setData] = useState<Record<string, Feature[]>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const loaded = useRef<Record<string, Feature[]>>({});
  const wanted = useMemo(() => layers.filter((l) => l.visible && !isRaster(l)), [layers]);
  const key = wanted.map((l) => l.id).join("|");

  useEffect(() => {
    if (!width || wanted.length === 0) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      for (const layer of wanted) {
        // A whole file is fetched once; a live service is asked again for each new view.
        if (layer.type === "geojson" && loaded.current[layer.id]) continue;
        loadFeatures(layer, view, width, height, abort.signal)
          .then((features) => {
            if (abort.signal.aborted) return;
            loaded.current[layer.id] = features;
            setData((d) => ({ ...d, [layer.id]: features }));
            setFailed((f) => f.filter((id) => id !== layer.id));
          })
          .catch(() => {
            if (!abort.signal.aborted) setFailed((f) => (f.includes(layer.id) ? f : [...f, layer.id]));
          });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
    // `key` stands for the layer list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, view.lat, view.lng, view.zoom, width, height]);

  const vectors: VectorData[] = useMemo(
    () => wanted.map((layer) => ({ layer, features: data[layer.id] ?? [] })),
    [wanted, data],
  );
  return { vectors, failed: wanted.filter((l) => failed.includes(l.id)) };
}
