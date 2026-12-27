import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { AskToJoin } from "@/features/friends/member-actions";
import { isInviteToken } from "@/lib/friends";
import { createClient } from "@/lib/supabase/server";

// The address is the secret, so it must not travel in referrers or search results.
export const metadata: Metadata = { title: "초대", referrer: "no-referrer", robots: { index: false } };
type Params = Promise<{ token: string }>;

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <>
    <h1 className="break-keep text-2xl font-bold leading-snug [overflow-wrap:anywhere]">{title}</h1>
    <div className="mt-3 space-y-6 break-keep leading-relaxed text-muted-foreground">{children}</div>
  </>
);
const wide = "h-12 w-full text-base font-bold";

async function Invite({ params }: { params: Params }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data: invite, error } = isInviteToken(token) ? await supabase.rpc("invite_info", { token }) : { data: null, error: null };
  if (error) {
    console.error("invite", error.code, error.message);
    return <Card title="초대를 불러오지 못했어요."><p>잠시 후 링크를 다시 열어 주세요.</p></Card>;
  }
  if (!invite) return <Card title="쓸 수 없는 초대 링크예요."><p>기간이 지났거나 꺼진 링크예요. 보내 준 친구에게 새 링크를 부탁해 주세요.</p></Card>;

  const { data: session } = await supabase.auth.getClaims();
  const next = new URLSearchParams({ next: `/invite/${token}` });
  const cover = <BookCover title={invite.title} color={invite.cover_color} className="mx-auto mb-10 w-40" />;
  if (invite.my_status === "approved") return <>{cover}<Card title="이미 함께하고 있는 앨범이에요."><Button asChild className={wide}><Link href={`/albums/${invite.album_id}`}>앨범 열기</Link></Button></Card></>;
  if (invite.my_status === "pending") {
    return <>{cover}<Card title="참여를 요청했어요."><p>{invite.owner_name}님이 승인하면 앨범을 볼 수 있어요. 승인되면 내 책장에 나타나요.</p><Button asChild variant="outline" className={`${wide} text-foreground`}><Link href="/library">내 책장으로</Link></Button></Card></>;
  }
  if (invite.my_status === "blocked") return <Card title="이 링크로는 참여할 수 없어요."><p>{invite.owner_name}님에게 새 초대 링크를 부탁해 주세요.</p></Card>;
  return (
    <>
      {cover}
      <Card title={`${invite.owner_name}님이 앨범에 초대했어요.`}>
        <p>사진과 이야기를 함께 모으는 비공개 앨범이에요. {invite.owner_name}님이 승인하면 볼 수 있어요.</p>
        {session?.claims ? <AskToJoin token={token} /> : (
          <div className="space-y-3">
            <Button asChild className={wide}><Link href={`/signup?${next}`}>가입하고 참여하기</Link></Button>
            <Button asChild variant="outline" className={`${wide} text-foreground`}><Link href={`/login?${next}`}>이미 계정이 있어요</Link></Button>
          </div>
        )}
      </Card>
    </>
  );
}

export default function InvitePage({ params }: { params: Params }) {
  return (
    <div className="mx-auto min-h-dvh max-w-[1120px] px-5">
      <header className="flex h-16 items-center lg:h-20"><Link href="/" className="inline-flex min-h-11 items-center text-xl font-bold">책팔자.</Link></header>
      <main className="mx-auto max-w-sm pb-20 pt-8 text-center">
        <Suspense fallback={<p role="status" className="py-24 text-muted-foreground">초대를 여는 중이에요…</p>}><Invite params={params} /></Suspense>
      </main>
    </div>
  );
}
