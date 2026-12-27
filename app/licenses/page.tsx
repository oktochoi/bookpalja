import type { Metadata } from "next";
import { InfoPage, InfoSection } from "@/components/info-page";
import { FONTS, PACKAGES, PHOTOS } from "@/lib/licenses";

export const metadata: Metadata = { title: "라이선스", description: "모아가 쓰는 사진, 글꼴, 아이콘과 소프트웨어의 출처와 라이선스." };
const row = "border-b py-3";

export default function LicensesPage() {
  return (
    <InfoPage title="라이선스">
      <InfoSection title="사진">
        <p>첫 화면과 예시 책의 사진이에요. 모두 Wikimedia Commons에 <a href="https://creativecommons.org/publicdomain/zero/1.0/deed.ko">CC0 1.0</a>으로 공개되어 있어요.</p>
        <ul className="!list-none border-t !pl-0 [&>li+li]:!mt-0">
          {PHOTOS.map(({ title, by, href }) => <li key={href} className={row}><a href={href}>{title}</a><span className="text-muted-foreground"> · {by}</span></li>)}
        </ul>
      </InfoSection>
      <InfoSection title="글꼴">
        <p>모두 <a href="https://openfontlicense.org/open-font-license-official-text/">SIL Open Font License 1.1</a>로 쓰고 있어요.</p>
        <ul className="!list-none border-t !pl-0 [&>li+li]:!mt-0">
          {FONTS.map(({ name, use, notice }) => <li key={name} className={row}><b>{name}</b><span className="text-muted-foreground"> · {use}</span><span lang="en" className="mt-0.5 block text-sm text-muted-foreground">{notice.replace(/,$/, "")}</span></li>)}
        </ul>
      </InfoSection>
      <InfoSection title="아이콘과 소프트웨어">
        <ul className="!list-none border-t !pl-0 [&>li+li]:!mt-0">
          {PACKAGES.map(({ name, license, note }) => <li key={name} className={row}><a href={`https://www.npmjs.com/package/${name}`}>{name}</a><span className="text-muted-foreground"> · {license}{note && ` · ${note}`}</span></li>)}
        </ul>
      </InfoSection>
      <InfoSection title="모아의 것"><p>로고, 책을 꾸미는 스티커와 도형, 예시 책의 구성은 모아가 직접 만들었어요. 이용자가 올린 사진과 글은 올린 사람의 것이에요.</p></InfoSection>
    </InfoPage>
  );
}
