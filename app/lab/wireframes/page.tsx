import Link from "next/link";
import { type ScreenId, screens, wireframeHref } from "@/features/wireframes/screens";
import { textButton } from "@/features/wireframes/ui";

/** Shrinks a real viewport so PC and mobile can be compared side by side. */
function Preview({ title, src, width, height, scale }: { title: string; src: string; width: number; height: number; scale: number }) {
  return (
    <div className="shrink-0 overflow-hidden border border-neutral-400" style={{ width: width * scale, height: height * scale }}>
      <iframe title={title} src={src} width={width} height={height} loading="lazy" style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }} />
    </div>
  );
}

export default function WireframeBoard() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 py-10">
      <h1 className="text-3xl font-bold">책팔자. 와이어프레임</h1>
      <p className="mt-3 max-w-2xl break-keep leading-relaxed">
        색과 사진을 넣기 전에 배치와 순서를 정하는 화면이에요. 내용은 모두 예시이고 저장되지 않아요. 아래 화면은 바로 눌러볼 수 있어요.
      </p>
      <p className="mt-3"><Link className={`${textButton} font-bold`} href="/lab/book-editor">실제로 써 볼 수 있는 책자 에디터 열기</Link></p>
      {(Object.keys(screens) as ScreenId[]).map((id) => {
        const screen = screens[id];
        return (
          <section key={id} className="mt-14">
            <h2 className="text-xl font-bold">{screen.code} {screen.name}</h2>
            <ul className="flex flex-wrap gap-x-5">
              {Object.entries(screen.states).map(([state, name]) => (
                <li key={state}><Link className={textButton} href={wireframeHref(id, state)}>{name}</Link></li>
              ))}
            </ul>
            <p className="mt-2 text-sm leading-relaxed text-neutral-700">PC: {screen.pc}<br />모바일: {screen.mobile}</p>
            <div className="mt-5 hidden gap-8 xl:flex">
              <Preview title={`${screen.name} PC`} src={wireframeHref(id)} width={1440} height={900} scale={0.62} />
              <Preview title={`${screen.name} 모바일`} src={wireframeHref(id)} width={390} height={844} scale={0.661} />
            </div>
          </section>
        );
      })}
    </main>
  );
}
