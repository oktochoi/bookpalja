import { displayFont } from "@/components/display-font";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Avatars } from "@/components/avatars";
import { Button } from "@/components/ui/button";
import { InviteLink } from "@/features/friends/invite-link";
import { AllowInBooks, AnswerRequest, LeaveAlbum, RemoveMember, ShareAllMine } from "@/features/friends/member-actions";
import { requireUser } from "@/lib/auth/user";
import { formatShortDay } from "@/lib/friends";

export const metadata: Metadata = { title: "함께하는 친구" };
type Params = Promise<{ albumId: string }>;

async function Friends({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/friends`);
  const { data: album } = await supabase.from("albums").select("title,owner_id").eq("id", albumId).maybeSingle();
  if (!album) return <AlbumHidden />;
  const isOwner = album.owner_id === userId;

  const [members, invites, mine, unasked] = await Promise.all([
    supabase.from("album_members").select("user_id,role,status").eq("album_id", albumId).in("status", ["pending", "approved"]).order("created_at", { ascending: true }),
    supabase.from("album_invites").select("expires_at").eq("album_id", albumId),
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("visibility", "private").limit(1),
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("visibility", "members").eq("digital_consent", false).limit(1000),
  ]);
  const names = members.data && (await supabase.from("profiles").select("id,display_name").in("id", members.data.map((member) => member.user_id)));
  const error = members.error ?? invites.error ?? names?.error;
  if (error || !members.data || !names?.data) {
    console.error("friends", error?.code, error?.message);
    return <Notice title="친구 목록을 불러오지 못했어요." action={<Button asChild variant="outline" size="lg"><Link href={`/albums/${albumId}`}>앨범으로</Link></Button>}>잠시 후 다시 시도해 주세요.</Notice>;
  }
  const nameOf = new Map(names.data.map((profile) => [profile.id, profile.display_name]));
  const people = members.data.map((member) => ({ albumId, userId: member.user_id, role: member.role, status: member.status, name: nameOf.get(member.user_id) ?? "이름 없음" }));
  const requests = isOwner ? people.filter((person) => person.status === "pending") : [];
  const approved = people.filter((person) => person.status === "approved");
  const expires = invites.data?.[0]?.expires_at;
  const until = expires && new Date(expires) > new Date() ? formatShortDay(expires) : null;

  return (
    <>
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {album.title}</Link>
      <h1 className={`${displayFont.className} mb-8 mt-2 text-[28px] leading-snug lg:text-4xl`}>함께하는 친구</h1>
      <div className="max-w-2xl space-y-9">
        {requests.length > 0 && (
          <section aria-labelledby="requests">
            <h2 id="requests" className="text-lg font-bold">참여 요청 {requests.length}</h2>
            <p className="mt-1 break-keep text-sm text-muted-foreground">이름은 본인이 적은 거예요. 아는 친구만 승인해 주세요.</p>
            <ul className="mt-2 divide-y">
              {requests.map((person) => (
                <li key={person.userId} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="font-bold [overflow-wrap:anywhere]">{person.name}</span><AnswerRequest {...person} /></li>
              ))}
            </ul>
          </section>
        )}
        {isOwner && <InviteLink albumId={albumId} albumTitle={album.title} until={until} />}
        <section aria-labelledby="members" className="border-t pt-6">
          <h2 id="members" className="text-lg font-bold">앨범을 보는 사람 {approved.length}</h2>
          <p className="mt-1 break-keep text-sm text-muted-foreground">서로의 사진과 책을 볼 수 있어요.{!isOwner && " 초대와 내보내기는 방장만 할 수 있어요."}</p>
          <ul className="mt-2 divide-y">
            {approved.map((person, i) => (
              <li key={person.userId} className="flex min-h-14 items-center gap-3 py-1.5">
                <Avatars names={[person.name]} first={i} />
                <span className="mr-auto min-w-0 [overflow-wrap:anywhere]">
                  <b>{person.name}</b>
                  <span className="text-sm text-muted-foreground">{person.userId === userId && " · 나"}{person.role === "owner" && " · 방장"}</span>
                </span>
                {isOwner && person.role !== "owner" && <RemoveMember {...person} />}
              </li>
            ))}
          </ul>
        </section>
        {!!mine.data?.length && (
          <section aria-labelledby="mine" className="border-t pt-6">
            <h2 id="mine" className="text-lg font-bold">나만 보기로 둔 내 기록이 있어요</h2>
            <p className="mb-2 mt-1 break-keep text-sm text-muted-foreground">기록마다 따로 바꿀 수도 있어요.</p>
            <ShareAllMine albumId={albumId} />
          </section>
        )}
        {approved.length > 1 && !!unasked.data?.length && (
          <section aria-labelledby="in-books" className="border-t pt-6">
            <h2 id="in-books" className="text-lg font-bold">친구가 만드는 책에 내 기록 담기</h2>
            <p className="mb-4 mt-1 break-keep text-sm text-muted-foreground">아직 허락하지 않은 기록이 {unasked.data.length}개 있어요. 허락하면 그 책을 선물 받은 사람도 볼 수 있어요. 인쇄는 기록마다 따로 허락해요.</p>
            <AllowInBooks albumId={albumId} />
          </section>
        )}
        {!isOwner && <section className="border-t pt-6"><LeaveAlbum albumId={albumId} /></section>}
      </div>
    </>
  );
}

export default function FriendsPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<p role="status" className="py-24 text-center text-muted-foreground">친구 목록을 불러오는 중이에요…</p>}><Friends params={params} /></Suspense></AppShell>;
}
