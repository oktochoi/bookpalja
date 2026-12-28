import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import clubCover from "@/assets/landing/club-cover.webp";
import clubOpen from "@/assets/landing/club-open.webp";
import friendsOpen from "@/assets/landing/friends-open.webp";
import makingOpen from "@/assets/landing/making-open.webp";
import brunch from "@/assets/landing/photos/brunch.jpg";
import dune from "@/assets/landing/photos/dune.jpg";
import latte from "@/assets/landing/photos/latte.jpg";
import sparkler from "@/assets/landing/photos/sparkler.jpg";
import sunset from "@/assets/landing/photos/sunset.jpg";
import travelCover from "@/assets/landing/travel-cover.webp";
import travelOpen from "@/assets/landing/travel-open.webp";
import twoCover from "@/assets/landing/two-cover.webp";
import twoOpen from "@/assets/landing/two-open.webp";
import { Logo } from "@/components/brand";
import { displayFont } from "@/components/display-font";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/features/landing/reveal";
import { Mailer } from "@/features/landing/mailer";
import { OpenSample } from "@/features/landing/sample-book";
import { type Example, Showcase } from "@/features/landing/showcase";
import { MAX_PAGES } from "@/lib/print/book";
import { cn } from "@/lib/utils";

const container = "mx-auto w-full max-w-[1240px] px-5 lg:px-10";
const heading = `${displayFont.className} break-keep text-[34px] leading-[1.25] lg:text-[56px]`;
const lead = "break-keep text-[17px] leading-relaxed lg:text-xl lg:leading-relaxed";
const Start = ({ className }: { className?: string }) => <Button asChild size="xl" className={className}><Link href="/library">시작하기</Link></Button>;

/** On opening the page: the words rise, the photos come together. */
const enter = "animate-in fade-in fill-mode-both duration-700 ease-out motion-reduce:animate-none";

/** A photo not in a book yet. */
const Loose = ({ src, sizes, className }: { src: StaticImageData; sizes: string; className: string }) => (
  <div aria-hidden className={cn(enter, "absolute overflow-hidden rounded-lg shadow-[0_10px_28px_-12px_rgb(39_37_45/0.45)]", className)}>
    <Image src={src} alt="" sizes={sizes} placeholder="blur" className="h-full w-full object-cover" />
  </div>
);

const BOOKS: Example[] = [
  { name: "여행", title: "바다까지 세 시간", cover: travelCover, open: travelOpen, alt: "펼친 여행 포토북. 차창 밖을 보는 사진과, 노을 앞에 나란히 선 친구들 사진" },
  { name: "모임", title: "산악부 스물한 번째 가을", cover: clubCover, open: clubOpen, alt: "펼친 모임 포토북. 산 정상에 둘러앉아 노을을 보는 사람들 사진이 두 쪽에 가득 차 있다" },
  { name: "둘이서", title: "둘의 토요일", cover: twoCover, open: twoOpen, alt: "펼친 둘이서 포토북. 카페의 커피 사진과, 불꽃놀이를 든 손 사진" },
];
/** What is printed; the same as an order allows. */
const PRINTED = [["크기", "A5"], ["쪽수", `최대 ${MAX_PAGES}쪽`], ["수량", "한 권부터"]];
/** Where friends are on the page being made, in percent of the opening. */
const FRIENDS = [
  { name: "민서", color: "#2f7a4f", box: "left-[58.6%] top-[10.4%] h-[36.4%] w-[32.6%] rotate-[2.5deg]" },
  { name: "하린", color: "#b4541c", box: "left-[5.4%] top-[54.4%] h-[14.6%] w-[34%]" },
];

export default function LandingPage() {
  return (
    <>
      <header className={cn(container, "absolute inset-x-0 top-0 z-20 flex h-16 items-center justify-between lg:h-20")}>
        <span className="text-primary"><Logo className="h-8 lg:h-9" /></span>
        <Link href="/library" className="inline-flex min-h-11 items-center font-bold">내 책장</Link>
      </header>

      <main>
        {/* The first screen: everything up to the button and the book, and nothing of the next part. */}
        <section className={cn(container, "flex h-svh min-h-[600px] flex-col overflow-hidden pb-6 pt-20 md:pt-28 lg:grid lg:grid-cols-[5fr_7fr] lg:items-center lg:grid-rows-1 lg:gap-6 lg:pb-14 lg:pt-20")}>
          <div className="relative z-10 shrink-0">
            <h1 className={cn(displayFont.className, enter, "slide-in-from-bottom-6 break-keep text-[clamp(36px,5.4svh,44px)] leading-[1.18] lg:text-[clamp(52px,8.6svh,84px)]")}>우리의<br />순간들을<br />하나로 모아.</h1>
            <p className={cn(lead, enter, "slide-in-from-bottom-6 mt-3 delay-150 lg:mt-7")}>함께 꾸민 포토북을<br className="hidden lg:block" /> 종이책으로 집에서 받아 보세요.</p>
            <div className={cn(enter, "slide-in-from-bottom-6 mt-5 delay-300 lg:mt-9")}><Start className="w-full sm:w-auto" /></div>
          </div>
          {/* Loose photos on their way into one book, as large as the rest of the screen allows. */}
          <div className="mt-5 grid min-h-0 flex-1 place-items-center [container-type:size] lg:mt-0 lg:h-full">
            <div className="relative aspect-[10/9] w-[min(100cqw,calc(100cqh*10/9))]">
              <Loose src={sunset} sizes="(min-width: 1024px) 330px, 46vw" className="slide-in-from-left-24 slide-in-from-top-16 delay-300 left-[3%] top-[3%] aspect-[4/3] w-[46%] -rotate-6 [&_img]:object-[30%_50%]" />
              <Loose src={sparkler} sizes="(min-width: 1024px) 230px, 34vw" className="slide-in-from-right-24 slide-in-from-top-16 delay-500 right-[3%] top-0 aspect-[4/5] w-[31%] rotate-[7deg] [&_img]:object-[70%_50%]" />
              <Loose src={latte} sizes="(min-width: 1024px) 240px, 34vw" className="slide-in-from-left-24 slide-in-from-bottom-16 delay-500 bottom-0 left-[7%] aspect-square w-[33%] rotate-[5deg] [&_img]:object-[95%_50%]" />
              <Loose src={dune} sizes="(min-width: 1024px) 330px, 46vw" className="slide-in-from-right-24 slide-in-from-bottom-16 delay-700 bottom-[1%] right-[3%] aspect-[4/3] w-[46%] -rotate-[4deg] [&_img]:object-[80%_50%]" />
              <OpenSample first src={friendsOpen} sizes="(min-width: 1024px) 700px, 100vw" alt="펼친 포토북. 왼쪽에는 파도 옆을 걷는 두 친구, 오른쪽에는 함께 먹은 아침 사진과 손글씨가 있다" className={cn(enter, "!absolute left-[4%] top-[20%] w-[92%] -rotate-2")} />
            </div>
          </div>
        </section>

        <section className="bg-[#EFEBE2] py-16 lg:py-20">
          <div className={container}>
            <Showcase heading="이런 책을 만들 수 있어요." headingClass={`${displayFont.className} break-keep text-[28px] leading-[1.3] lg:text-[44px]`} books={BOOKS} />
          </div>
        </section>

        <section className="flex items-center bg-primary py-16 text-primary-foreground md:py-20 lg:min-h-svh lg:py-16">
          <div className={cn(container, "lg:grid lg:grid-cols-[4fr_9fr] lg:items-center lg:gap-14")}>
            <Reveal>
              <h2 className={heading}>따로 찍고,<br />같이 모아.</h2>
              <p className={cn(lead, "mt-5 max-w-[420px]")}>한 페이지를 여럿이 동시에 꾸며요. 초대받은 사람은 가입하지 않아도 돼요.</p>
            </Reveal>
            <Reveal delay={150} className="mt-12 lg:mt-0">
              <OpenSample src={makingOpen} sizes="(min-width: 1240px) 800px, 100vw" alt="두 친구가 같은 페이지에서 각자 사진과 글을 고치는 모습">
                {FRIENDS.map(({ name, color, box }, i) => (
                  <Reveal key={name} aria-hidden delay={600 + i * 250} className={cn("absolute border-2 lg:border-[3px]", box)} style={{ borderColor: color }}>
                    <span className="absolute -left-0.5 bottom-full rounded-t-md px-2 py-0.5 text-xs font-bold text-white lg:-left-[3px] lg:px-3 lg:py-1 lg:text-base" style={{ backgroundColor: color }}>{name}</span>
                  </Reveal>
                ))}
              </OpenSample>
            </Reveal>
          </div>
        </section>

        <section className="flex items-center overflow-hidden py-16 md:py-20 lg:min-h-svh lg:py-16">
          <div className={cn(container, "grid items-center gap-10 md:grid-cols-2 lg:grid-cols-[4fr_6fr] lg:gap-14")}>
            <Reveal>
              <h2 className={heading}>진짜 책으로<br />집까지 배송.</h2>
              <p className={cn(lead, "mt-5 max-w-[420px]")}>만든 그대로 인쇄하고 제본해서 보내요.</p>
              <dl className="mt-8 grid max-w-[420px] grid-cols-3 border-t pt-5">
                {PRINTED.map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-sm text-muted-foreground">{name}</dt>
                    <dd className="mt-1 break-keep text-lg font-bold lg:text-xl">{value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
            <Reveal delay={150}><Mailer left={clubCover} right={travelCover} /></Reveal>
          </div>
        </section>

        <section className="flex items-center bg-peach py-16 md:py-20 lg:min-h-svh lg:py-16">
          <div className={cn(container, "grid items-center gap-10 md:grid-cols-2 lg:gap-20")}>
            <Reveal delay={150} className="relative order-2 aspect-[4/3] overflow-hidden rounded-2xl md:order-1">
              <Image src={brunch} alt="여럿이 둘러앉은 아침 식탁 위로 손을 뻗는 모습" sizes="(min-width: 1024px) 560px, (min-width: 768px) 46vw, 100vw" placeholder="blur" className="h-full w-full object-cover" />
            </Reveal>
            <Reveal className="order-1 md:order-2">
              <h2 className={heading}>첫 사진 한 장부터<br />시작해요.</h2>
              <p className={cn(lead, "mt-5 max-w-[440px]")}>앨범을 만들고 링크를 보내면 함께 채울 수 있어요.</p>
              <Start className="mt-8 w-full sm:w-auto" />
            </Reveal>
          </div>
        </section>
      </main>
      <SiteFooter className="max-w-[1240px] px-5 lg:px-10" />
    </>
  );
}
