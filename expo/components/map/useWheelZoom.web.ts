import { useEffect, useRef, type RefObject } from "react";

/** Calls `onWheel` with the scroll amount in pixels and the pointer's position inside the element. */
export function useWheelZoom(ref: RefObject<unknown>, onWheel: (deltaY: number, x: number, y: number) => void) {
  const handler = useRef(onWheel);
  handler.current = onWheel;
  useEffect(() => {
    const el = ref.current as HTMLElement | null;
    if (!el?.addEventListener) return;
    const listener = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      handler.current(dy, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", listener, { passive: false });
    return () => el.removeEventListener("wheel", listener);
  }, [ref]);
}
