import { displayFont } from "@/components/display-font";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AlbumHidden } from "@/components/album-hidden";
import { AppShell, Notice } from "@/components/app-shell";
import { Avatars } from "@/components/avatars";
import { Button } from "@/components/ui/button";
import { ListLoading } from "@/components/loading";
import { InviteLink } from "@/features/friends/invite-link";
import { AllowPrinting, AnswerRequest, EndGift, LeaveAlbum, RemoveMember, ShareAllMine } from "@/features/friends/member-actions";
import { MyDefaults } from "@/features/friends/consent-tools";
import { NewsAboutPeople } from "@/features/friends/news-about-people";
import { requireUser } from "@/lib/auth/user";
import { myDefaults } from "@/lib/consent";
import { origin } from "@/lib/origin";
import type { Database } from "@/lib/supabase/database.types";
import { formatShortDay } from "@/lib/friends";

export const metadata: Metadata = { title: "함께하는 사람" };
type Params = Promise<{ albumId: string }>;

/** Without the link itself until the SQL that keeps it is applied. */
async function readInvite(supabase: SupabaseClient<Database>, albumId: string) {
  const full = await supabase.from("album_invites").select("expires_at,link").eq("album_id", albumId);
  if (full.error?.code !== "42703") return full;
  const { data, error } = await supabase.from("album_invites").select("expires_at").eq("album_id", albumId);
  return { data: data?.map((invite) => ({ ...invite, link: null })) ?? null, error };
}

async function Friends({ params }: { params: Params }) {
  const { albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) return <AlbumHidden />;
  const { supabase, userId } = await requireUser(`/albums/${albumId}/friends`);
  const { data: album } = await supabase.from("albums").select("title,owner_id").eq("id", albumId).maybeSingle();
  if (!album) return <AlbumHidden />;
  const isOwner = album.owner_id === userId;

  const [members, invites, kept, unprinted, gifts, answers] = await Promise.all([
    supabase.from("album_members").select("user_id,role,status").eq("album_id", albumId).in("status", ["pending", "approved"]).order("created_at", { ascending: true }),
    readInvite(supabase, albumId),
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("digital_consent", false).limit(1000),
    supabase.from("memories").select("id").eq("album_id", albumId).eq("author_id", userId).eq("digital_consent", true).eq("print_consent", false).limit(1000),
    supabase.rpc("album_gifts", { target_album: albumId }),
    myDefaults(supabase, albumId, userId),
  ]);
  const names = members.data && (await supabase.from("profiles").select("id,display_name").in("id", members.data.map((member) => member.user_id)));
  const error = members.error ?? invites.error ?? names?.error;
  if (error || !members.data || !names?.data) {
    console.error("friends", error?.code, error?.message);
    return <Notice title="멤버 목록을 불러오지 못했어요." action={<Button asChild variant="outline" size="lg"><Link href={`/albums/${albumId}`}>앨범으로</Link></Button>}>잠시 후 다시 시도해 주세요.</Notice>;
  }
  const nameOf = new Map(names.data.map((profile) => [profile.id, profile.display_name]));
  const people = members.data.map((member) => ({ albumId, userId: member.user_id, role: member.role, status: member.status, name: nameOf.get(member.user_id) ?? "이름 없음" }));
  const requests = isOwner ? people.filter((person) => person.status === "pending") : [];
  const approved = people.filter((person) => person.status === "approved");
  // Before the SQL that brings it there is nothing to show.
  if (gifts.error && gifts.error.code !== "PGRST202") console.error("album gifts", gifts.error.code, gifts.error.message);
  const books = gifts.data ?? [];
  const given = books.flatMap((book) => (book.gift ? [{ ...book, gift: book.gift }] : []));
  const { expires_at: expires, link } = invites.data?.[0] ?? {};
  const until = expires && new Date(expires) > new Date() ? formatShortDay(expires) : null;

  return (
    <>
      <NewsAboutPeople userId={userId} />
      <Link href={`/albums/${albumId}`} className="inline-flex min-h-11 items-center text-sm [overflow-wrap:anywhere]">← {album.title}</Link>
      <h1 className={`${displayFont.className} mb-8 mt-2 text-[28px] leading-snug lg:text-4xl`}>함께하는 사람</h1>
      <div className="max-w-2xl space-y-9">
        {requests.length > 0 && (
          <section aria-labelledby="requests">
            <h2 id="requests" className="text-lg font-bold">참여 요청 {requests.length}</h2>
            <p className="mt-1 break-keep text-sm text-muted-foreground">이름은 본인이 적은 거예요. 아는 사람만 승인해 주세요.</p>
            <ul className="mt-2 divide-y">
              {requests.map((person) => (
                <li key={person.userId} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="font-bold [overflow-wrap:anywhere]">{person.name}</span><AnswerRequest {...person} /></li>
              ))}
            </ul>
          </section>
        )}
        {isOwner && <InviteLink albumId={albumId} albumTitle={album.title} myName={nameOf.get(userId) ?? "방장"} until={until} link={link ? `${await origin()}/invite/${link}` : null} />}
        <section aria-labelledby="members" className="border-t pt-6">
          <h2 id="members" className="text-lg font-bold">앨범을 보는 사람 {approved.length}</h2>
          <p className="mt-1 break-keep text-sm text-muted-foreground">서로의 사진과 책을 볼 수 있어요.</p>
          <ul className="mt-2 divide-y">
            {approved.map((person, i) => (
              <li key={person.userId} className="flex min-h-14 items-center gap-3 py-1.5">
                <Avatars names={[person.name]} first={i} />
                <span className="mr-auto min-w-0 [overflow-wrap:anywhere]">
                  <b>{person.name}</b>
                  <span className="text-sm text-muted-foreground">{person.userId === userId && " · 나"}{person.role === "owner" && " · 방장"}</span>
                </span>
                {isOwner && person.role !== "owner" && <RemoveMember {...person} books={books.filter((book) => book.creator_id === person.userId)} others={given.some((book) => book.creator_id !== person.userId)} />}
              </li>
            ))}
          </ul>
        </section>
        {isOwner && given.length > 0 && (
          <section aria-labelledby="gifts" className="border-t pt-6">
            <h2 id="gifts" className="text-lg font-bold">앨범 밖으로 보낸 선물 {given.length}</h2>
            <ul className="mt-2 divide-y">
              {given.map(({ book_id, title, gift }) => (
                <li key={book_id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <span className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                    <b>{title}</b>
                    <span className="block break-keep text-sm text-muted-foreground">{gift.maker_name ? `${gift.maker_name}님이 만듦` : "만든 사람을 알 수 없음"} · {gift.until ? `${formatShortDay(gift.until)}까지 열 수 있음` : "링크 기간 끝남"} · {gift.readers}명이 봄</span>
                  </span>
                  <EndGift bookId={book_id} title={title} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {answers && (
          <section aria-labelledby="answers" className="border-t pt-6">
            <h2 id="answers" className="text-lg font-bold">다른 멤버가 만든 책에 내 사진 쓰기</h2>
            <MyDefaults key={`${answers.print} ${answers.gift}`} albumId={albumId} answers={{ print: answers.print, gift: answers.gift }} />
            <p className="break-keep text-sm text-muted-foreground">앞으로 올리는 기록에 처음부터 골라 둘 답이에요. 이미 올린 기록은 그 기록의 ‘수정하기’에서 바꿔요.</p>
          </section>
        )}
        {!!kept.data?.length && (
          <section aria-labelledby="kept" className="border-t pt-6">
            <h2 id="kept" className="text-lg font-bold">아직 함께 쓰지 않는 내 기록 {kept.data.length}개</h2>
            <p className="mb-2 mt-1 break-keep text-sm text-muted-foreground">공유하면 앨범 멤버 모두가 보고 책에 담을 수 있어요.</p>
            <ShareAllMine albumId={albumId} />
          </section>
        )}
        {approved.length > 1 && !!unprinted.data?.length && (
          <section aria-labelledby="print" className="border-t pt-6">
            <h2 id="print" className="text-lg font-bold">인쇄 허락이 없는 내 기록 {unprinted.data.length}개</h2>
            <p className="mb-4 mt-1 break-keep text-sm text-muted-foreground">허락하면 다른 멤버가 주문한 종이책에도 들어가고, 인쇄한 책에서는 뺄 수 없어요.</p>
            <AllowPrinting albumId={albumId} />
          </section>
        )}
        {!isOwner && <section className="border-t pt-6"><LeaveAlbum albumId={albumId} books={books} /></section>}
      </div>
    </>
  );
}

export default function FriendsPage({ params }: { params: Params }) {
  return <AppShell path="/library"><Suspense fallback={<ListLoading className="mt-28 max-w-2xl" />}><Friends params={params} /></Suspense></AppShell>;
}
