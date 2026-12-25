import { Suspense, lazy } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Legend } from "@/components/Legend";
import { DEFAULT_MAP_VIEW } from "@/lib/geographic-preference";
import { loadSession } from "@/lib/map-sessions";

// Leaflet is browser-only: lazy-loaded and rendered behind <ClientOnly>.
const LeafletMap = lazy(() => import("@/components/LeafletMap"));

export const Route = createFileRoute("/embed/$id")({
  head: () => ({
    meta: [
      { title: "Embedded map — GIS Map Viewer" },
      { name: "description", content: "A read-only shared map from GIS Map Viewer." },
      { property: "og:title", content: "Embedded map — GIS Map Viewer" },
      { property: "og:description", content: "A read-only shared map from GIS Map Viewer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EmbedPage,
});

const message = "flex h-full w-full items-center justify-center p-6 text-center text-sm";

function EmbedPage() {
  const { id } = Route.useParams();
  const loading = <div className={`${message} text-muted-foreground`}>Loading map…</div>;
  return (
    <div className="map-page dark relative h-dvh w-full overflow-hidden bg-background text-foreground">
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <EmbedMap id={id} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}

function EmbedMap({ id }: { id: string }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["embed-map", id],
    queryFn: () => loadSession(id),
    retry: false,
  });
  if (isPending) return <div className={`${message} text-muted-foreground`}>Loading map…</div>;
  if (isError || !data)
    return (
      <div role="alert" className={message}>
        This map isn't shared any more, or the link is wrong.
      </div>
    );
  const { state } = data;
  return (
    <>
      <div className="map-surface absolute inset-0">
        <LeafletMap
          readOnly
          basemapId={state.basemapId}
          overlays={state.overlays}
          drawings={state.drawings}
          view={state.view ?? DEFAULT_MAP_VIEW}
          track={[]}
          fitLayer={null}
          bounds={null}
          flyTo={null}
          editing={null}
        />
      </div>
      <div className="absolute left-2 top-2 z-[1100] grid max-w-[calc(100%-1rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card/95 px-3 py-2 text-sm shadow-lg backdrop-blur">
        <h1 className="min-w-0 truncate font-semibold">{data.name}</h1>
        {/* An embed sits inside another site's page, so the full map opens in a new tab. */}
        <a
          href={`/?map=${id}`}
          target="_blank"
          rel="noopener"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Open full map <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <Legend
        overlays={state.overlays}
        drawings={state.drawings}
        className="absolute bottom-8 right-14 z-[1100]"
      />
    </>
  );
}
