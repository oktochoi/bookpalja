import { X } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

const CLOSE_PX = 70;

/** From below on phones, with the page above it still in use. Pulling its head down closes it. */
export function Sheet({ label, onClose, className, children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const from = useRef<number | null>(null);
  const [pulled, setPulled] = useState(0);
  const pull = (event: PointerEvent) => { if (from.current !== null) setPulled(Math.max(0, event.clientY - from.current)); };
  const release = (event: PointerEvent) => {
    if (from.current === null) return;
    const far = event.type === "pointerup" && event.clientY - from.current > CLOSE_PX;
    from.current = null;
    setPulled(0);
    if (far) onClose();
  };
  return (
    <section
      aria-label={label}
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
      style={{ transform: pulled ? `translateY(${pulled}px)` : undefined }}
      className={cn("flex max-h-[42dvh] shrink-0 flex-col rounded-t-2xl border-t bg-background", className)}
    >
      <header
        className="relative flex shrink-0 touch-none items-center justify-between pb-1 pl-5 pr-2 pt-3"
        onPointerDown={(event) => {
          if ((event.target as Element).closest("button")) return;
          from.current = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={pull}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span aria-hidden className="absolute inset-x-0 top-2 mx-auto h-1 w-9 rounded-full bg-foreground/20" />
        <h2 className="font-bold">{label}</h2>
        <IconButton label="닫기" onClick={onClose}><X /></IconButton>
      </header>
      <div className="min-h-0 overflow-y-auto px-5 pb-5 pt-1">{children}</div>
    </section>
  );
}
