"use client";

import { useEffect, useRef, useState } from "react";

const EVENT = "moa-toast";
/** Long enough to read, longer for more words. */
const shownFor = (text: string) => Math.max(4000, text.length * 120);

/** Says how something went, over the page, and goes by itself. Not for what still needs an answer: that stays in place. */
export const toast = (text: string) => { window.dispatchEvent(new CustomEvent(EVENT, { detail: text })); };

/** One for the whole app. A new message takes the place of the last. */
export function ToastLayer() {
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const hear = (event: Event) => setMessage({ text: (event as CustomEvent<string>).detail });
    window.addEventListener(EVENT, hear);
    return () => window.removeEventListener(EVENT, hear);
  }, []);
  useEffect(() => {
    if (!message) return;
    const box = ref.current!;
    if (box.matches(":popover-open")) box.hidePopover();
    box.showPopover(); // over open dialogs as well
    const timer = setTimeout(() => setMessage(null), shownFor(message.text));
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div aria-live="polite">
      {message && <p ref={ref} popover="manual" data-testid="toast" className="pointer-events-none fixed inset-x-0 bottom-auto top-[76px] mx-auto my-0 w-fit max-w-[min(440px,calc(100vw-32px))] break-keep rounded-[10px] border-0 bg-foreground px-4 py-3 text-center text-sm font-medium leading-snug text-background shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2">{message.text}</p>}
    </div>
  );
}
