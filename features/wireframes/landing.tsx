import Link from "next/link";
import { memories } from "./data";
import { wireframeHref } from "./screens";
import { OpenBook, PageMock, PhotoBox, primaryButton, textButton } from "./ui";

const start = wireframeHref("album", "empty");
const container = "mx-auto w-full max-w-[1280px] px-5 lg:px-10";
const FAQ = [
  ["꼭 회원가입을 해야 하나요?", "초대받은 친구는 가입하지 않아도 참여할 수 있어요. 앨범을 새로 만들 때는 로그인이 필요해요."],
  ["친구는 어떻게 초대하나요?", "앨범에서 초대 링크를 보내 주세요. 방장이 참여 요청을 승인하면 함께 기록할 수 있어요."],
  ["다른 사람이 우리 사진을 볼 수 있나요?", "앨범은 비공개예요. 방장이 승인한 사람만 볼 수 있고, 내 기록을 나만 보기로 둘 수도 있어요."],
  ["사진과 PDF는 어떻게 받나요?", "완성한 책은 웹에서 넘겨 볼 수 있어요. PDF로 받는 방법은 준비되면 안내할게요."],
  ["배송은 얼마나 걸리나요?", "아직 제작 일정을 정하고 있어요. 확정되면 주문 전에 알려 드릴게요."],
];

export function LandingWireframe() {
  return (
    <>
      <header className={`${container} flex h-16 items-center gap-5 lg:h-20`}>
        <span className="mr-auto text-xl font-bold">책팔자.</span>
        <a href="#how" className={`${textButton} hidden no-underline md:inline-flex`}>서비스 안내</a>
        <Link href={wireframeHref("album")} className={`${textButton} no-underline`}>내 책장</Link>
        <Link href={start} className={`${textButton} hidden font-bold no-underline md:inline-flex`}>시작하기</Link>
      </header>

      <main>
        <section className={`${container} grid gap-8 pb-16 pt-6 lg:grid-cols-12 lg:items-center lg:gap-6 lg:py-16`}>
          <div className="lg:col-span-5">
            <h1 className="break-keep text-[36px] font-bold leading-[1.2] lg:text-[60px]">함께한 시간이 사라지지 않도록.</h1>
            <p className="mt-5 max-w-md break-keep text-base leading-relaxed lg:text-lg">친구들과 사진 한 장, 짧은 이야기를 모아 우리만의 포토북을 만들어요.</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link href={start} className={primaryButton}>우리의 추억 모으기</Link>
              <a href="#how" className={textButton}>어떻게 만들어요?</a>
            </div>
          </div>
          <figure className="lg:col-span-7">
            <OpenBook left={{ kind: "photo", memoryId: "m9" }} right={{ kind: "grid", memoryId: "m6" }} />
            <figcaption className="mt-3 text-sm text-neutral-600">예시 이미지예요. 실물 샘플을 만든 뒤 사진으로 바꿔요.</figcaption>
          </figure>
        </section>

        <section id="how" className="bg-neutral-100 py-12 lg:py-24">
          <div className={container}>
            <h2 className="sr-only">만드는 방법</h2>
            <ol className="grid gap-10 md:grid-cols-3 md:gap-6">
              {[["사진을 모으고", "사진 등록 화면"], ["이야기를 더하고", "기록 목록 화면"], ["한 권으로 남겨요.", "책 미리보기 화면"]].map(([title, label]) => (
                <li key={title}>
                  <PhotoBox label={label} ratio={4 / 3} />
                  <p className="mt-4 text-xl font-bold">{title}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={`${container} py-12 lg:py-24`}>
          <h2 className="text-2xl font-bold lg:text-[32px]">이런 순간을 담아요</h2>
          <ul className="mt-8 grid gap-10 md:grid-cols-3 md:gap-6">
            {[["동아리", "m4"], ["함께한 여행", "m9"], ["친구에게", "m10"]].map(([name, id]) => (
              <li key={name}>
                <OpenBook left={{ kind: id === "m10" ? "letter" : "photo", memoryId: id }} right={{ kind: "photo", memoryId: "m5" }} />
                <p className="mt-4 text-lg font-bold">{name}</p>
                <p className="text-sm text-neutral-600">예시 포토북</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-neutral-100 py-12 lg:py-24">
          <div className={`${container} grid gap-8 lg:grid-cols-12 lg:gap-6`}>
            <div className="lg:col-span-4">
              <h2 className="break-keep text-2xl font-bold lg:text-[32px]">사진과 짧은 글만 넣으면 돼요.</h2>
              <Link href={start} className={`${textButton} mt-3`}>내 사진으로 시작하기</Link>
            </div>
            <ul className="grid grid-cols-3 gap-3 lg:col-span-8 lg:gap-6">
              {([["인생샷", "photo", "m12"], ["추억 네 컷", "grid", "m6"], ["그때 못했던 말", "letter", "m10"]] as const).map(([name, kind, memoryId]) => (
                <li key={name}>
                  <div className="border border-neutral-300" style={{ aspectRatio: 148 / 210 }}><PageMock page={{ kind, memoryId }} /></div>
                  <p className="mt-3 break-keep text-sm font-bold lg:text-base">{name}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={`${container} py-12 lg:py-24`}>
          <h2 className="text-2xl font-bold lg:text-[32px]">같은 책을 세 가지로</h2>
          <ul className="mt-8 grid gap-8 md:grid-cols-3 md:gap-6">
            {[["웹으로 감상", "휴대폰 속 웹 북"], ["PDF", "PDF 파일 화면"], ["실물 책", "반으로 접어 묶은 A5 책"]].map(([name, label]) => (
              <li key={name}>
                <PhotoBox label={label} ratio={4 / 3} />
                <p className="mt-4 text-lg font-bold">{name}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-neutral-700">실물 책은 주문 후 제작돼요. 가격은 제작 방식이 정해지면 안내할게요.</p>
        </section>

        <section className={`${container} max-w-[820px] pb-12 lg:pb-24`}>
          <h2 className="text-2xl font-bold lg:text-[32px]">자주 묻는 질문</h2>
          <div className="mt-6 divide-y divide-neutral-300 border-y border-neutral-300">
            {FAQ.map(([question, answer]) => (
              <details key={question} className="py-1">
                <summary className="flex min-h-12 cursor-pointer items-center font-bold">{question}</summary>
                <p className="break-keep pb-5 leading-relaxed text-neutral-700">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="bg-neutral-900 py-16 text-center text-white lg:py-24">
          <h2 className="break-keep px-5 text-2xl font-bold lg:text-[36px]">첫 사진 한 장이면 충분해요.</h2>
          <Link href={start} className={`${primaryButton} mt-7 !bg-white !text-neutral-900 hover:!bg-neutral-200`}>우리의 추억 모으기</Link>
        </section>
      </main>
      <footer className={`${container} flex flex-wrap gap-x-6 py-8 text-sm text-neutral-600`}>
        <span className="mr-auto">책팔자. · 화면 속 기록 {memories.length}개는 모두 예시예요.</span>
        <span>문의·이용약관·개인정보 (준비 중)</span>
      </footer>
    </>
  );
}
