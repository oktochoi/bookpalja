import type { Metadata, ResolvingMetadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { type ReactNode, Suspense, cache } from "react";
import { AppHeader } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { BookLoading } from "@/components/loading";
import { JoinForm } from "@/features/friends/join-form";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { isGuest } from "@/lib/auth/user";
import { GUEST_NAME, WHO_SEES, invitedTo } from "@/lib/sharing";
import { isInviteToken } from "@/lib/friends";
import { origin } from "@/lib/origin";
import { published } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<{ token: string }>;
const look = cache(async (token: string) => (isInviteToken(token) ? (await createClient()).rpc("invite_info", { token }) : { data: null, error: null }));

/** KakaoTalk and others show the title and the line below it under a link that was sent. */
export async function generateMetadata({ params }: { params: Params }, parent: ResolvingMetadata): Promise<Metadata> {
  const { data: invite } = await look((await params).token);
  const says = invite
    ? { title: invitedTo(invite.owner_name, invite.title), description: "가입하지 않고 이름만 적어도 참여할 수 있어요." }
    : { title: "모아 앨범 초대", description: "사진을 모아 책으로 만드는 앨범이에요." };
  // Words of its own would otherwise take the picture of the site away.
  const { openGraph, twitter } = await parent;
  // The address is the secret, so it must not travel in referrers or search results.
  return { title: "초대", description: says.description, openGraph: { ...says, images: openGraph?.images }, twitter: { card: "summary_large_image", ...says, images: twitter?.images }, referrer: "no-referrer", robots: { index: false } };
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <>
    <h1 className="break-keep text-2xl font-bold leading-snug [overflow-wrap:anywhere]">{title}</h1>
    <div className="mt-3 space-y-6 break-keep leading-relaxed text-muted-foreground">{children}</div>
  </>
);
const wide = "w-full";

async function Invite({ params }: { params: Params }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data: invite, error } = await look(token);
  if (error) {
    console.error("invite", error.code, error.message);
    return <Card title="초대를 불러오지 못했어요."><p>잠시 후 링크를 다시 열어 주세요.</p></Card>;
  }
  if (!invite) return <Card title="쓸 수 없는 초대 링크예요."><p>기간이 지났거나 꺼진 링크예요. 보내 준 사람에게 새 링크를 부탁해 주세요.</p></Card>;

  const { data: session } = await supabase.auth.getClaims();
  // Opening a gift asks for no name, but joining an album does.
  const nameless = !!session?.claims && isGuest(session.claims)
    && (await supabase.from("profiles").select("display_name").eq("id", session.claims.sub).maybeSingle()).data?.display_name === GUEST_NAME;
  const me = session?.claims?.sub;
  // Always in the same place, so that it notices the answer.
  const watch = me && <NewsAboutPeople userId={me} waiting={invite.my_status === "pending"} opens={invite.my_status === "approved" ? `/albums/${invite.album_id}` : null} />;
  const next = new URLSearchParams({ next: `/invite/${token}` });
  const agent = (await headers()).get("user-agent") ?? "";
  const kakao = /KAKAOTALK/i.test(agent);
  const inApp = kakao || /Instagram|FBAN|FBAV|\bLine\/|NAVER\(inapp/i.test(agent);
  const cover = <BookCover title={invite.title} color={invite.cover_color} className="mx-auto mb-10 w-40" />;
  if (invite.my_status === "approved") return <>{watch}{cover}<Card title="이미 함께하고 있는 앨범이에요."><Button asChild size="lg" className={wide}><Link href={`/albums/${invite.album_id}`}>앨범 열기</Link></Button></Card></>;
  if (invite.my_status === "pending") {
    return <>{watch}{cover}<Card title="참여를 요청했어요."><p>{invite.owner_name}님이 승인하면 앨범이 바로 열려요. 이 화면을 닫아도 내 책장에서 볼 수 있어요.</p>{session?.claims && isGuest(session.claims) && <p className="text-sm">지금은 이 브라우저에서만 다시 들어올 수 있어요. <Link href="/account" className="font-bold text-primary underline underline-offset-4">계정 만들기</Link></p>}<Button asChild size="lg" variant="outline" className={`${wide} text-foreground`}><Link href="/library">내 책장으로</Link></Button></Card></>;
  }
  if (invite.my_status === "blocked") return <>{watch}<Card title="이 링크로는 참여할 수 없어요."><p>{invite.owner_name}님에게 새 초대 링크를 부탁해 주세요.</p></Card></>;
  return (
    <>
      {watch}
      {cover}
      <Card title={invitedTo(invite.owner_name, invite.title)}>
        <p>사진과 글을 함께 모아 책으로 만드는 앨범이에요. 참여를 요청하고 {invite.owner_name}님이 승인하면 열려요.</p>
        {session?.claims ? <JoinForm token={token} named={!nameless} asks={!!invite.asks} /> : (
          <div className="space-y-3">
            {inApp && (
              <div className="rounded-[10px] bg-secondary p-4 text-left text-sm text-foreground">
                <p className="font-bold">나중에도 이 앨범을 보려면 다른 브라우저에서 참여해 주세요.</p>
                <p className="mt-1">{kakao ? "카카오톡" : "이 앱"} 안에서 참여하면 Safari나 Chrome으로 이어지지 않아요.{!kakao && " 메뉴에서 ‘다른 브라우저로 열기’를 눌러 주세요."}</p>
                {kakao && <Button asChild variant="outline" className="mt-3"><a href={`kakaotalk://web/openExternal?url=${encodeURIComponent(`${await origin()}/invite/${token}`)}`}>다른 브라우저로 열기</a></Button>}
              </div>
            )}
            <JoinForm token={token} named={false} asks={!!invite.asks} />
            <p className="flex flex-wrap justify-center gap-x-6 text-sm">
              <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/login?${next}`}>이미 계정이 있어요</Link>
              <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/signup?${next}`}>가입하고 참여하기</Link>
            </p>
          </div>
        )}
        <p className="border-t pt-4 text-left text-sm">{WHO_SEES}{published().policies && <> <Link href="/privacy" className="underline underline-offset-4">개인정보 처리방침</Link></>}</p>
      </Card>
    </>
  );
}

export default function InvitePage({ params }: { params: Params }) {
  return (
    <div className="min-h-dvh">
      <AppHeader home="/" />
      <main className="mx-auto max-w-sm px-5 pb-20 pt-8 text-center">
        <Suspense fallback={<BookLoading label="초대를 여는 중" />}><Invite params={params} /></Suspense>
      </main>
    </div>
  );
}
