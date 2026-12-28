import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import friendsOpen from "@/assets/landing/friends-open.webp";
import { InfoPage, InfoSection } from "@/components/info-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "모아 소개", description: "친구들과 사진을 모으고 함께 꾸며 한 권으로 만드는 비공개 앨범, 모아." };

export default function AboutPage() {
  return (
    <InfoPage title="모아 소개">
      <p className="mt-5 max-w-[640px] break-keep text-lg leading-relaxed lg:text-xl lg:leading-relaxed">같은 날을 함께 보내도 사진은 각자의 휴대폰에 남아요. 모아는 그 사진과 이야기를 한곳에 모으고, 함께 꾸며서 한 권의 종이책으로 보내 드려요.</p>
      <figure className="mt-10 lg:mt-14">
        <Image src={friendsOpen} alt="펼친 포토북. 왼쪽에는 파도 옆을 걷는 두 친구, 오른쪽에는 함께 먹은 아침 사진과 손글씨가 있다" sizes="(min-width: 1160px) 1080px, 100vw" placeholder="blur" className="h-auto w-full rounded-[2px]" />
        <figcaption className="mt-3 text-sm text-muted-foreground">모아의 편집기로 만든 예시 책</figcaption>
      </figure>
      <div className="grid gap-x-16 md:grid-cols-2 lg:grid-cols-4">
        <InfoSection title="따로 찍고"><p>초대받은 친구가 각자 찍은 사진과 짧은 글을 앨범에 남겨요. 친구는 가입하지 않고 이름만 적어도 참여할 수 있어요.</p></InfoSection>
        <InfoSection title="같이 모아"><p>모은 사진과 글로 A5 책을 만들어요. 한 책을 여럿이 동시에 고치고, 누가 어디를 만지는지 서로 볼 수 있어요.</p></InfoSection>
        <InfoSection title="책으로 받아"><p>다 만든 책은 한 권부터 주문할 수 있어요. 인쇄하고 제본해서 적어 준 주소로 보내요.</p></InfoSection>
        <InfoSection title="우리끼리"><p>앨범은 비공개예요. 앨범을 만든 사람이 승인한 사람만 사진과 책을 볼 수 있고, 들어온 사람끼리는 모두 함께 써요.</p></InfoSection>
      </div>
      <div className="mt-14 flex flex-wrap gap-3">
        <Button asChild size="xl"><Link href="/library">시작하기</Link></Button>
        <Button asChild size="xl" variant="outline"><Link href="/help">이용 안내</Link></Button>
      </div>
    </InfoPage>
  );
}
