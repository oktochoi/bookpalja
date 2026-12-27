"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** Fades in when scrolled to. Without scripts, or for those who want less motion, it is simply there. */
export function Reveal({ children, delay = 0, className, ...rest }: { children?: ReactNode; delay?: number; className?: string; style?: React.CSSProperties; "aria-hidden"?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    // What is already on screen must not blink.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || element.getBoundingClientRect().top < innerHeight) return;
    element.style.opacity = "0";
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      element.style.opacity = "";
      element.animate([{ opacity: 0, translate: "0 28px" }, { opacity: 1, translate: "0 0" }], { duration: 700, delay, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" });
    }, { threshold: 0.15 });
    observer.observe(element);
    return () => {
      observer.disconnect();
      element.style.opacity = "";
    };
  }, [delay]);
  return <div ref={ref} className={className} {...rest}>{children}</div>;
}
