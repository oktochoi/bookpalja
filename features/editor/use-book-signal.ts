import { useSignal } from "@/lib/use-signal";

/** Tells when a book changed. The signal carries only a revision, never contents. */
export function useBookSignal(bookId: string | null, { onSignal, onCheck }: { onSignal: (revision: number) => void; onCheck: (again: boolean) => void }) {
  return useSignal(bookId && `book:${bookId}`, {
    onSignal: (event, payload) => {
      if (event === "changed") onSignal(Number(payload.revision));
      // Somebody is no longer in the album; perhaps the person here.
      else if (event === "room" && !document.hidden) onCheck(true);
    },
    onCheck,
  });
}
