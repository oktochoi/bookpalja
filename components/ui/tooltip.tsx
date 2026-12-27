"use client";

import { useEffect, useRef } from "react";

const DELAY_MS = 350;
const GAP_PX = 8;

/** Shows `data-tip` of whatever is pointed at or reached by keyboard. One for a whole page; fingers get none. */
export function TooltipLayer() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current!;
    let timer = 0;
    let owner: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      owner = null;
      if (tip.matches(":popover-open")) tip.hidePopover();
    };
    const show = (target: Element) => {
      if (!target.isConnected) return;
      tip.textContent = target.getAttribute("data-tip");
      tip.showPopover(); // over open dialogs as well
      const [box, own] = [target.getBoundingClientRect(), tip.getBoundingClientRect()];
      const below = box.bottom + GAP_PX + own.height < innerHeight;
      tip.style.left = `${Math.min(innerWidth - own.width - GAP_PX, Math.max(GAP_PX, box.left + (box.width - own.width) / 2))}px`;
      tip.style.top = `${below ? box.bottom + GAP_PX : box.top - GAP_PX - own.height}px`;
    };
    const over = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType === "touch") return;
      const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      if (target === owner) return;
      hide();
      if (!target || (event.type === "focusin" && !target.matches(":focus-visible"))) return;
      owner = target;
      timer = window.setTimeout(() => show(target), DELAY_MS);
    };
    const events = [["pointerover", over], ["focusin", over], ["pointerdown", hide], ["focusout", hide], ["keydown", hide], ["scroll", hide]] as const;
    for (const [name, act] of events) document.addEventListener(name, act, true);
    return () => {
      clearTimeout(timer);
      for (const [name, act] of events) document.removeEventListener(name, act, true);
    };
  }, []);
  // The button says its own name, so this is only for the eyes.
  return <div ref={ref} popover="manual" aria-hidden data-testid="tooltip" className="pointer-events-none fixed inset-auto m-0 whitespace-pre rounded-md border-0 bg-foreground px-2.5 py-1.5 text-xs font-medium text-background" />;
}
