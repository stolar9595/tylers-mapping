import * as Dialog from "@radix-ui/react-dialog";
import { DRAWING_COLOR, drawingSummary, type Drawing } from "@/lib/measure";

const KIND = { line: "Line", area: "Area", note: "Pin" } as const;

/** Title, note, colour and label visibility for one drawing. */
export function DrawingEditor({
  drawing,
  onSave,
  onDelete,
  onReshape,
  onClose,
}: {
  drawing: Drawing;
  onSave: (drawing: Drawing) => void;
  onDelete: () => void;
  onReshape: () => void;
  onClose: () => void;
}) {
  const pin = drawing.kind === "note";
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[1600] bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="dark fixed left-1/2 top-1/2 z-[1610] max-h-[90dvh] w-[min(24rem,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl bg-card p-5 text-foreground shadow-xl"
        >
          <Dialog.Title className="font-semibold">
            {KIND[drawing.kind]}
            {!pin && (
              <span className="ml-2 font-normal text-muted-foreground">
                {drawingSummary(drawing)}
              </span>
            )}
          </Dialog.Title>
          <form
            className="gis-tools gis-modal mt-3 grid gap-3 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const label = String(form.get("label") ?? "").trim();
              const note = String(form.get("note") ?? "").trim();
              const next: Drawing = {
                id: drawing.id,
                kind: drawing.kind,
                points: drawing.points,
                color: String(form.get("color") ?? DRAWING_COLOR),
                showLabel: form.get("showLabel") === "on",
              };
              if (label) next.label = label;
              if (note) next.note = note;
              onSave(next);
            }}
          >
            <label>
              {pin ? "Label" : "Title"}
              <input
                name="label"
                required={pin}
                maxLength={pin ? 4096 : 120}
                defaultValue={drawing.label ?? ""}
                placeholder={pin ? "Pin label" : "e.g. North trail"}
              />
            </label>
            <label>
              Note
              <textarea
                name="note"
                rows={4}
                maxLength={4096}
                defaultValue={drawing.note ?? ""}
                placeholder="Details, observations, reminders…"
                className="w-full min-w-0 rounded-md border border-input bg-background p-2 text-base"
              />
            </label>
            <label>
              Colour
              <input name="color" type="color" defaultValue={drawing.color ?? DRAWING_COLOR} />
            </label>
            <label className="flex items-center gap-2">
              <input
                name="showLabel"
                type="checkbox"
                defaultChecked={drawing.showLabel !== false}
                className="h-5! w-5! shrink-0"
              />
              Always show the label on the map
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="mr-auto"
                onClick={() => {
                  if (window.confirm("Delete this drawing?")) onDelete();
                }}
              >
                Delete
              </button>
              {!pin && (
                <button type="button" onClick={onReshape}>
                  Edit shape
                </button>
              )}
              <button type="button" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary">
                Save
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
