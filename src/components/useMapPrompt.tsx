import { useCallback, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";

type Prompt = {
  title: string;
  initial: string;
  limit: number;
  resolve: (value: string | null) => void;
};

export function useMapPrompt() {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const ask = useCallback(
    (title: string, initial: string, limit: number) =>
      new Promise<string | null>((resolve) => setPrompt({ title, initial, limit, resolve })),
    [],
  );

  function finish(value: string | null) {
    prompt?.resolve(value);
    setPrompt(null);
  }

  const dialog = prompt && (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[1600] bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="dark fixed left-1/2 top-1/2 z-[1610] max-h-[90dvh] w-[min(24rem,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl bg-card p-5 text-foreground shadow-xl"
        >
          <Dialog.Title className="mb-3 font-semibold">{prompt.title}</Dialog.Title>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const value = String(new FormData(event.currentTarget).get("text")).trim();
              if (value) finish(value);
            }}
          >
            <input
              aria-label={prompt.title}
              name="text"
              required
              pattern=".*\S.*"
              maxLength={prompt.limit}
              defaultValue={prompt.initial}
              onFocus={(e) => e.target.select()}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="min-h-11 px-4" onClick={() => finish(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-md bg-primary px-4 text-primary-foreground"
              >
                Save
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
  return { ask, dialog };
}
