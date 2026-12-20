import { useEffect, useRef, useState } from "react";
import { haversine, type LatLng } from "@/lib/measure";

export function useTrack() {
  const [points, setPoints] = useState<LatLng[]>([]);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const watch = useRef<number | null>(null);
  function stop() {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setActive(false);
  }
  useEffect(
    () => () => {
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    },
    [],
  );
  function start() {
    if (!navigator.geolocation) {
      setError("GPS requires a secure browser with location access.");
      return;
    }
    if (watch.current !== null) return;
    setError("");
    setActive(true);
    try {
      const id = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (watch.current !== id) return;
          const pt: LatLng = [coords.latitude, coords.longitude];
          setPoints((prev) =>
            prev.length && haversine(prev[prev.length - 1]!, pt) < 3 ? prev : [...prev, pt],
          );
        },
        () => {
          if (watch.current === id) {
            stop();
            setError("Recording stopped. Check GPS signal and location permissions.");
          }
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
      );
      watch.current = id;
    } catch {
      stop();
      setError("GPS unavailable. Check browser permissions.");
    }
  }
  return {
    points,
    active,
    start,
    stop,
    error,
    clear: () => {
      stop();
      setPoints([]);
      setError("");
    },
  };
}
