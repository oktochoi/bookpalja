import type { StaticImageData } from "next/image";
import { CoverSample } from "./sample-book";

const sizes = "(min-width: 1024px) 300px, (min-width: 768px) 20vw, 42vw";

/** Two printed books sliding out of the envelope they are sent in. A drawing until there is a photo of a real one. */
export function Mailer({ left, right }: { left: StaticImageData; right: StaticImageData }) {
  return (
    <figure className="mx-auto w-full max-w-[480px] lg:max-w-[660px]">
      <div role="img" aria-label="배송 봉투에서 나오는 포토북 두 권" className="relative aspect-[10/9]">
        {/* The open flap and the inside, behind the books. */}
        <svg aria-hidden viewBox="0 0 1000 900" className="absolute inset-0 size-full">
          <path d="M44 470 L190 262 Q206 240 234 240 H766 Q794 240 810 262 L956 470 Z" fill="#C49A68" />
          <path d="M44 470 L190 262 Q206 240 234 240 H766 Q794 240 810 262 L956 470" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="3" />
          <rect x="40" y="440" width="920" height="200" fill="#8F6C45" />
        </svg>
        <CoverSample src={left} alt="" sizes={sizes} className="!absolute left-[13%] top-[5%] w-[39%] -rotate-6" />
        <CoverSample src={right} alt="" sizes={sizes} className="!absolute right-[12%] top-[1%] w-[39%] rotate-[5deg]" />
        {/* The front, folded from three sides. */}
        <svg aria-hidden viewBox="0 0 1000 900" className="absolute inset-0 size-full overflow-visible [filter:drop-shadow(0_22px_22px_rgb(39_37_45/0.28))]">
          <path d="M40 470 L500 560 L960 470 V874 Q960 896 938 896 H62 Q40 896 40 874 Z" fill="#C9A06F" />
          <path d="M40 470 L430 700 L40 896 Z" fill="#D2AB7B" />
          <path d="M960 470 L570 700 L960 896 Z" fill="#CDA574" />
          <path d="M40 880 L460 640 Q500 618 540 640 L960 880 V874 Q960 896 938 896 H62 Q40 896 40 874 Z" fill="#DAB586" />
          <path d="M44 880 L460 641 Q500 619 540 641 L956 880" fill="none" stroke="#7d5c36" strokeOpacity=".35" strokeWidth="2.5" />
          <path d="M40 470 L500 560 L960 470" fill="none" stroke="#7d5c36" strokeOpacity=".3" strokeWidth="2.5" />
        </svg>
        <div className="absolute bottom-[8%] left-1/2 w-[44%] -translate-x-1/2 -rotate-1 rounded-sm bg-[#FFFEFB] px-[4%] py-[3%] text-foreground shadow-[0_2px_5px_rgb(39_37_45/0.22)]">
          <p className="text-xs text-muted-foreground lg:text-sm">받는 사람</p>
          <p className="mt-0.5 font-bold lg:text-xl">우리 집</p>
          <span className="mt-[7%] block h-px bg-foreground/25" />
          <span className="mt-[7%] block h-px w-3/4 bg-foreground/25" />
        </div>
      </div>
      <figcaption className="mt-5 text-center text-sm text-muted-foreground">예시 그림이에요. 실제 포장은 다를 수 있어요.</figcaption>
    </figure>
  );
}
