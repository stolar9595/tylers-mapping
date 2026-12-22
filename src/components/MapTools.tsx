import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  FolderOpen,
  Link2,
  MapPin,
  PenLine,
  Ruler,
  Save,
  Square,
  Trash2,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import type { DrawMode } from "@/components/LeafletMap";
import { deleteSession, listMySessions, type MapSessionSummary } from "@/lib/map-sessions";
import { Button } from "@/components/ui/button";

const panelClass =
  "map-tool-panel pointer-events-auto rounded-xl border border-border bg-card/90 shadow-lg backdrop-blur";
const btn =
  "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50";

export function DrawToolbar({
  mode,
  onMode,
  drawingCount,
  onClear,
}: {
  mode: DrawMode;
  onMode: (m: DrawMode) => void;
  drawingCount: number;
  onClear: () => void;
}) {
  const tools: { id: Exclude<DrawMode, null>; label: string; Icon: typeof Ruler }[] = [
    { id: "line", label: "Distance", Icon: Ruler },
    { id: "area", label: "Area", Icon: Square },
    { id: "note", label: "Note", Icon: MapPin },
  ];
  return (
    <div className={`${panelClass} flex flex-wrap items-center gap-1 p-1`}>
      <PenLine className="mx-1 h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      {tools.map(({ id, label, Icon }) => (
        <Button
          variant="ghost"
          size="sm"
          key={id}
          type="button"
          aria-pressed={mode === id}
          onClick={() => onMode(mode === id ? null : id)}
          className={`${btn} ${mode === id ? "border-primary bg-primary/20 text-primary" : ""}`}
        >
          <Icon className="h-3.5 w-3.5" /> {label}
        </Button>
      ))}
      {drawingCount > 0 && (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={onClear}
          className={btn}
          title="Clear drawings"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear
        </Button>
      )}
      {drawingCount > 0 && !mode && (
        <p className="basis-full px-2 pb-1 text-xs text-muted-foreground">
          Tap a drawing to edit it. Drag points to move them.
        </p>
      )}
    </div>
  );
}

export function SessionControls({
  currentId,
  currentName,
  isMine,
  isPublic,
  onSave,
  onShare,
  onOpen,
  onPrivate,
  onDeleted,
  onNew,
}: {
  currentId: string | null;
  currentName: string | null;
  isMine: boolean;
  isPublic: boolean;
  onSave: (asNew: boolean) => Promise<void>;
  onShare: () => Promise<void>;
  onOpen: (id: string) => void;
  onPrivate: () => Promise<void>;
  onDeleted: () => void;
  onNew: () => void;
}) {
  const [signedIn, setSignedIn] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [maps, setMaps] = useState<MapSessionSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function refresh() {
    try {
      setMaps(await listMySessions());
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not load maps");
    }
  }

  async function run(fn: () => Promise<void>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg(done);
      if (listOpen) await refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <div className={`${panelClass} px-3 py-2 text-xs text-foreground`}>
        {currentName && <div className="mb-1 font-semibold">Viewing: {currentName}</div>}
        <Link
          to="/auth"
          search={{ next: currentId ? `/?map=${currentId}` : "/" }}
          className="font-semibold text-primary hover:underline"
        >
          Sign in to save your maps →
        </Link>
      </div>
    );
  }

  return (
    <div className={`${panelClass} space-y-2 p-2 text-xs`}>
      {currentName && (
        <div className="truncate px-1 font-semibold">
          {currentName}
          {!isMine && (
            <span className="ml-1 font-normal text-muted-foreground">(shared with you)</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          disabled={busy}
          className={btn}
          onClick={() => run(() => onSave(!isMine || !currentId), "Map saved")}
        >
          <Save className="h-3.5 w-3.5" /> {currentId && isMine ? "Save" : "Save map"}
        </Button>
        {currentId && isMine && isPublic && (
          <Button size="sm" disabled={busy} onClick={() => run(onPrivate, "Map is private")}>
            Make private
          </Button>
        )}
        {currentId && isMine && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            disabled={busy}
            className={btn}
            onClick={() => run(onShare, "Share link copied")}
          >
            {isPublic ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />} Share
            link
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={async () => {
            const next = !listOpen;
            setListOpen(next);
            if (next) await refresh();
          }}
        >
          <FolderOpen className="h-3.5 w-3.5" /> My maps
        </Button>
        {currentId && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            disabled={busy}
            onClick={onNew}
          >
            New
          </Button>
        )}
      </div>
      {msg && <div className="px-1 text-muted-foreground">{msg}</div>}
      {listOpen && (
        <ul className="max-h-48 space-y-1 overflow-auto">
          {maps.length === 0 && <li className="px-1 text-muted-foreground">No saved maps yet.</li>}
          {maps.map((m) => (
            <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="truncate rounded px-1 py-1 text-left hover:bg-accent"
                onClick={() => {
                  if (busy) return;
                  onOpen(m.id);
                  setListOpen(false);
                }}
              >
                {m.name}
                {m.isPublic && <span className="ml-1 text-muted-foreground">· shared</span>}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                aria-label={`Delete ${m.name}`}
                className="rounded p-1 text-muted-foreground hover:text-destructive"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Delete this saved map?"))
                    void run(async () => {
                      await deleteSession(m.id);
                      if (m.id === currentId) onDeleted();
                    }, "Map deleted");
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
