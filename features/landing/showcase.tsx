"use client";

import type { StaticImageData } from "next/image";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CoverSample, OpenSample } from "./sample-book";

export type Example = { name: string; title: string; text: string; cover: StaticImageData; open: StaticImageData; alt: string };

/** Example books, one at a time. All lie in the same place, so choosing another moves nothing else. */
export function Showcase({ heading, headingClass, books }: { heading: string; headingClass: string; books: Example[] }) {
  const id = useId();
  const [chosen, setChosen] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  function move(event: KeyboardEvent) {
    const to = { ArrowRight: chosen + 1, ArrowLeft: chosen - 1, Home: 0, End: books.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = (to + books.length) % books.length;
    setChosen(next);
    tabs.current[next]?.focus();
  }
  return (
    <>
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <h2 id={`${id}-title`} className={headingClass}>{heading}</h2>
        <div role="tablist" aria-labelledby={`${id}-title`} onKeyDown={move} className="flex gap-2">
          {books.map(({ name }, i) => (
            <button
              key={name}
              ref={(node) => { tabs.current[i] = node; }}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={i === chosen}
              aria-controls={`${id}-book-${i}`}
              tabIndex={i === chosen ? 0 : -1}
              onClick={() => setChosen(i)}
              className={cn("min-h-11 cursor-pointer rounded-full px-5 font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none", i === chosen ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-black/5")}
            >{name}</button>
          ))}
        </div>
      </div>
      <div className="mt-8 grid lg:mt-10">
        {books.map(({ name, title, text, cover, open, alt }, i) => (
          <div
            key={name}
            role="tabpanel"
            id={`${id}-book-${i}`}
            aria-labelledby={`${id}-tab-${i}`}
            className={cn(
              "col-start-1 row-start-1 grid grid-cols-[2fr_3fr] items-center gap-x-6 gap-y-7 transition-[opacity,visibility] duration-300 motion-reduce:transition-none md:grid-cols-[1fr_2fr] md:gap-x-8 md:gap-y-9 lg:gap-x-12",
              i !== chosen && "invisible opacity-0",
            )}
          >
            {/* Cover and opening are drawn to one scale, as they would lie side by side. */}
            <OpenSample src={open} sizes="(min-width: 1240px) 742px, (min-width: 768px) 62vw, 100vw" alt={alt} className="col-span-2 md:order-2 md:col-span-1" />
            <CoverSample src={cover} sizes="(min-width: 1240px) 371px, (min-width: 768px) 31vw, 38vw" alt={`‘${title}’ 표지`} />
            <div className="md:order-3 md:col-span-2">
              <h3 className="break-keep text-xl font-bold lg:text-2xl">{title}</h3>
              <p className="mt-1.5 break-keep leading-relaxed text-muted-foreground">{text} <span className="max-md:mt-1 max-md:block">모아의 편집기로 만든 예시 책이에요.</span></p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
