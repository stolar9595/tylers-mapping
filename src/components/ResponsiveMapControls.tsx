import { useRef, useSyncExternalStore, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const compactQuery =
  "(max-width: 767px), (max-width: 1023px) and (orientation: portrait), (max-width: 1023px) and (max-height: 500px)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function ResponsiveMapControls({
  header,
  layers,
  basemap,
  open,
  onOpenChange,
}: {
  header: ReactNode;
  layers: ReactNode;
  basemap: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toolsRef = useRef<HTMLDivElement>(null);
  const layersRef = useRef<HTMLDivElement>(null);
  const compact = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );

  if (!compact)
    return (
      <>
        <div className="pointer-events-none absolute inset-x-2 top-2 z-[1100] flex flex-col gap-2 sm:inset-x-3 sm:top-3 sm:flex-row sm:items-start sm:justify-between">
          {header}
          {layers}
        </div>
        <div className="pointer-events-none absolute bottom-8 left-2 z-[1100]">{basemap}</div>
      </>
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="absolute left-2 top-2 z-[1100] grid max-w-[calc(100%-4rem)] grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-lg border border-border bg-card/95 p-1 pr-3 text-foreground shadow-lg">
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label="Open map menu"
            title="Open map menu"
          >
            <Menu />
          </Button>
        </SheetTrigger>
        <span className="min-w-0 truncate text-sm font-semibold">GIS Map Viewer</span>
      </div>
      <SheetPortal>
        <SheetOverlay className="z-[1400] bg-foreground/40 motion-reduce:animate-none data-[state=closed]:pointer-events-none!" />
        <Dialog.Content
          aria-describedby={undefined}
          className="dark map-sidebar fixed inset-y-0 left-0 z-[1500] flex w-[min(360px,calc(100%-3.5rem))] flex-col border-r border-border bg-background text-foreground shadow-lg data-[state=open]:animate-in data-[state=open]:slide-in-from-left motion-reduce:animate-none"
        >
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center border-b border-border px-4 py-2">
            <SheetTitle className="min-w-0 text-base">Map menu</SheetTitle>
            <SheetClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11"
                aria-label="Close map menu"
                title="Close map menu"
              >
                <X />
              </Button>
            </SheetClose>
          </div>
          <nav
            aria-label="Map menu shortcuts"
            className="grid grid-cols-2 border-b bg-muted/40 text-sm font-semibold"
          >
            <button
              className="hover:bg-accent"
              onClick={() => toolsRef.current?.scrollIntoView({ block: "start" })}
            >
              Tools
            </button>
            <button
              className="border-l hover:bg-accent"
              onClick={() => layersRef.current?.scrollIntoView({ block: "start" })}
            >
              Layers &amp; basemap
            </button>
          </nav>
          <div className="map-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6">
            <div ref={toolsRef}>{header}</div>
            <div ref={layersRef}>{layers}</div>
            <section className="border-t border-border py-3">
              <h2 className="mb-2 text-xs font-semibold text-muted-foreground">Basemap</h2>
              {basemap}
            </section>
          </div>
        </Dialog.Content>
      </SheetPortal>
    </Sheet>
  );
}
