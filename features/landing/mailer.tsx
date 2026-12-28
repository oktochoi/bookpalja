import type { StaticImageData } from "next/image";
import { CoverSample } from "./sample-book";

const sizes = "(min-width: 1024px) 300px, 42vw";

/** Two printed books sliding out of the envelope they are sent in. */
export function Mailer({ left, right }: { left: StaticImageData; right: StaticImageData }) {
  return (
    <div role="img" aria-label="배송 봉투에서 나오는 포토북 두 권" className="relative mx-auto aspect-[10/9] w-full max-w-[480px] lg:max-w-[660px]">
      <div className="absolute inset-x-[4%] bottom-0 top-[36%] rounded-xl bg-[#B58E60]" />
      <CoverSample src={left} alt="" sizes={sizes} className="!absolute left-[12%] top-[5%] w-[41%] -rotate-6" />
      <CoverSample src={right} alt="" sizes={sizes} className="!absolute right-[11%] top-[1%] w-[41%] rotate-[5deg]" />
      <div className="absolute inset-x-[4%] bottom-0 top-[52%] rounded-b-xl bg-[#CFA978] shadow-[0_-10px_18px_-10px_rgb(39_37_45/0.45),0_24px_40px_-24px_rgb(39_37_45/0.6)]">
        <div className="absolute bottom-[16%] left-[7%] w-[46%] -rotate-1 rounded-sm bg-[#FFFEFB] px-[4%] py-[3.5%] text-foreground">
          <p className="text-xs text-muted-foreground lg:text-sm">받는 사람</p>
          <p className="mt-0.5 font-bold lg:text-xl">우리 집</p>
          <span className="mt-[8%] block h-px bg-foreground/25" />
          <span className="mt-[8%] block h-px w-3/4 bg-foreground/25" />
        </div>
        <span className="absolute bottom-[16%] right-[8%] rounded-sm border-2 border-primary px-2.5 py-1 text-sm font-bold text-primary lg:text-lg">포토북</span>
      </div>
    </div>
  );
}
