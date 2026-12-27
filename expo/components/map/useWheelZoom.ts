import type { RefObject } from "react";

/** Scroll-wheel and trackpad zoom exist only in the browser; phones pinch. */
export function useWheelZoom(_ref: RefObject<unknown>, _onWheel: (deltaY: number, x: number, y: number) => void) {}
