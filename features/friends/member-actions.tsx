"use client";

import { ActionButton } from "./action-button";
import type { AlbumGift } from "@/lib/supabase/database.types";
import { allowPrinting, decideMember, leaveAlbum, shareAllMine } from "./actions";
import { takeBackGift } from "@/features/sharing/actions";

type Person = { albumId: string; userId: string; name: string };

const titles = (books: AlbumGift[]) => `‘${books[0].title}’${books.length > 1 ? ` 외 ${books.length - 1}권` : ""}`;
/** What happens to the books and gifts of someone who goes. */
const afterwards = (books: AlbumGift[], leaving: boolean) => {
  const given = books.filter((book) => book.gift);
  return [
    books.length && `\n${leaving ? "내가" : "이 멤버가"} 만든 책 ${titles(books)}은 방장이 이어받아요.`,
    given.length && `\n${titles(given)}의 선물 링크는 꺼지고, 이미 연 사람도 더 이상 볼 수 없어요.`,
  ].filter(Boolean).join("");
};

export const AnswerRequest = ({ albumId, userId, name }: Person) => (
  <div className="flex gap-2">
    <ActionButton label="승인" name={`${name} 승인`} variant="default" className="px-5" run={() => decideMember(albumId, userId, "approved")} />
    <ActionButton label="거절" name={`${name} 거절`} done={`${name}님의 요청을 거절했어요.`} run={() => decideMember(albumId, userId, "rejected")} />
  </div>
);

export const RemoveMember = ({ albumId, userId, name, books, others }: Person & { books: AlbumGift[]; /** Books others gave away, which this person may have opened. */ others: boolean }) => (
  <ActionButton
    label="내보내기"
    name={`${name} 내보내기`}
    variant="ghost"
    done={`${name}님을 내보냈어요.`}
    run={() => decideMember(albumId, userId, "revoked")}
    confirm={{ title: `${name}님을 내보낼까요?`, text: `앨범을 더 이상 볼 수 없게 돼요. 올린 기록은 앨범에 남지만 책에서는 빠져요.${afterwards(books, false)}${others ? "\n다른 책의 선물 링크를 받았다면 그 책은 계속 볼 수 있어요. 막으려면 ‘앨범 밖으로 보낸 선물’에서 링크를 꺼 주세요." : ""}\n다시 부르려면 새 초대 링크를 보내면 돼요.`, label: "내보내기" }}
  />
);

export const LeaveAlbum = ({ albumId, books }: { albumId: string; books: AlbumGift[] }) => (
  <ActionButton
    label="앨범 나가기"
    run={() => leaveAlbum(albumId)}
    confirm={{ title: "이 앨범에서 나갈까요?", text: `앨범을 더 이상 볼 수 없고 내 기록도 고칠 수 없어요. 올린 기록은 앨범에 남으니, 원하지 않으면 먼저 지워 주세요.${afterwards(books, true)}`, label: "나가기" }}
  />
);

export const ShareAllMine = ({ albumId }: { albumId: string }) => <ActionButton label="모두 공유하기" variant="ghost" className="-mx-2 px-2 font-bold text-primary" done="이제 모두 보고 책에 담을 수 있어요." run={() => shareAllMine(albumId)} />;

export const AllowPrinting = ({ albumId }: { albumId: string }) => <ActionButton label="내 기록 모두 인쇄 허락하기" done="다른 멤버가 만든 종이책에도 들어가요." run={() => allowPrinting(albumId)} />;

/** For the album's owner, whoever made the gift. */
export const EndGift = ({ bookId, title }: { bookId: string; title: string }) => (
  <ActionButton
    label="링크 끄기"
    name={`${title} 선물 링크 끄기`}
    run={() => takeBackGift(bookId)}
    confirm={{ title: `‘${title}’ 선물 링크를 끌까요?`, text: "이미 연 사람도 더 이상 책을 볼 수 없어요. 화면을 저장해 둔 것까지 지울 수는 없어요.", label: "끄기" }}
  />
);
