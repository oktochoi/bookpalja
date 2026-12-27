import type { CSSProperties } from "react";
import { SPREAD_WIDTH_MM, bounds, pageOffset } from "@/lib/print/book";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, type PageElement } from "@/lib/print/page-schema";
import { cn } from "@/lib/utils";
import type { Peer } from "./use-room";

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;
const initial = (name: string) => [...name][0] ?? "?";
/** One of each person, however many windows they have open. */
export const onePerPerson = (peers: Peer[]) => peers.filter((peer, i) => peers.findIndex((other) => other.user === peer.user) === i);
const SHOWN = 3;

/** Who else is here. Pressing one goes to where they are. */
export function PeerAvatars({ peers, where, onGo, className }: { peers: Peer[]; where: (spread: string | null) => string | null; onGo: (spread: string) => void; className?: string }) {
  const people = onePerPerson(peers);
  if (!people.length) return null;
  return (
    <ul aria-label={`함께 보고 있는 사람 ${people.length}명`} className={cn("flex shrink-0 items-center", className)}>
      {people.slice(0, SHOWN).map((peer) => {
        const place = where(peer.spread);
        const label = `${peer.name}님, ${place ?? "들어오는 중"}${place ? (peer.typing ? "에서 글 쓰는 중" : " 보는 중") : ""}`;
        return (
          <li key={peer.user}>
            <button type="button" data-tip={label} aria-label={label} onClick={() => peer.spread && onGo(peer.spread)} className="grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:w-10">
              <span className="grid size-8 place-items-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: peer.color }}>{initial(peer.name)}</span>
            </button>
          </li>
        );
      })}
      {people.length > SHOWN && <li className="px-1 text-xs font-bold" data-tip={people.slice(SHOWN).map((peer) => peer.name).join(", ")}>+{people.length - SHOWN}</li>}
    </ul>
  );
}

/** Small marks next to a spread in the list. */
export function PeerDots({ peers }: { peers: Peer[] }) {
  return (
    <span className="flex gap-0.5">
      {onePerPerson(peers).slice(0, 4).map((peer) => (
        <span key={peer.user} data-tip={`${peer.name}님이 보는 중`} className="grid size-4 place-items-center rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: peer.color }}>{initial(peer.name)}</span>
      ))}
    </span>
  );
}

const Tag = ({ peer, children, style }: { peer: Peer; children: string; style?: CSSProperties }) => (
  <span className="absolute max-w-28 truncate whitespace-nowrap rounded-[3px] px-1 py-px text-[10px] font-medium leading-tight text-white" style={{ backgroundColor: peer.color, ...style }}>{children}</span>
);

/** What others hold and point at, laid over the paper. Never part of the book, so never in a PDF. */
export function PeerMarks({ peers, elements, onlyPage }: { peers: Peer[]; elements: PageElement[]; onlyPage: number | null }) {
  const left = onlyPage === null ? 0 : pageOffset(onlyPage);
  const width = onlyPage === null ? SPREAD_WIDTH_MM : PAGE_WIDTH_MM;
  return (
    <div aria-hidden data-testid="peer-marks" className="pointer-events-none absolute inset-0 overflow-hidden">
      {peers.map((peer) => {
        const element = elements.find(({ id }) => id === peer.part);
        if (!element) return null;
        const box = bounds(element);
        if (box.right < left || box.left > left + width) return null;
        return (
          <div key={peer.session} data-peer-part={element.id}>
            <span
              className="absolute border-2"
              style={{ left: percent(element.x - left, width), top: percent(element.y, PAGE_HEIGHT_MM), width: percent(element.w, width), height: percent(element.h, PAGE_HEIGHT_MM), transform: `rotate(${element.rotation}deg)`, borderColor: peer.color, borderStyle: peer.typing ? "dashed" : "solid" }}
            />
            <Tag peer={peer} style={{ left: `max(0px, ${percent(box.left - left, width)})`, top: `max(0px, calc(${percent(box.top, PAGE_HEIGHT_MM)} - 16px))` }}>
              {peer.typing ? `${peer.name}님이 쓰는 중` : peer.name}
            </Tag>
          </div>
        );
      })}
      {peers.map((peer) => {
        if (!peer.at) return null;
        const x = peer.at[0] * SPREAD_WIDTH_MM - left;
        if (x < 0 || x > width) return null;
        return (
          <div key={peer.session} data-peer-cursor={peer.user} className="absolute transition-[left,top] duration-200 ease-linear motion-reduce:transition-none" style={{ left: percent(x, width), top: `${peer.at[1] * 100}%` }}>
            <svg width="12" height="13.5" viewBox="0 0 16 18" className="block"><path d="M1 1l4.5 14 2.8-5.6L14 7.5z" fill={peer.color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            {/* Said once: what they hold already carries the name. */}
            {!elements.some(({ id }) => id === peer.part) && <Tag peer={peer} style={{ left: 9, top: 11 }}>{peer.name}</Tag>}
          </div>
        );
      })}
    </div>
  );
}
