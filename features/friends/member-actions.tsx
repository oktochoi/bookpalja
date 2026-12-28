"use client";

import { ActionButton } from "./action-button";
import { allowPrinting, askToJoin, decideMember, leaveAlbum, shareAllMine } from "./actions";

type Person = { albumId: string; userId: string; name: string };

export const AnswerRequest = ({ albumId, userId, name }: Person) => (
  <div className="flex gap-2">
    <ActionButton label="승인" name={`${name} 승인`} variant="default" className="px-5" run={() => decideMember(albumId, userId, "approved")} />
    <ActionButton label="거절" name={`${name} 거절`} run={() => decideMember(albumId, userId, "rejected")} />
  </div>
);

export const RemoveMember = ({ albumId, userId, name }: Person) => (
  <ActionButton
    label="내보내기"
    name={`${name} 내보내기`}
    variant="ghost"
    run={() => decideMember(albumId, userId, "revoked")}
    confirm={{ title: `${name}님을 내보낼까요?`, text: "앨범을 더 이상 볼 수 없게 돼요. 올린 기록은 앨범에 남지만 책에서는 빠져요. 다시 부르려면 새 초대 링크를 보내면 돼요.", label: "내보내기" }}
  />
);

export const LeaveAlbum = ({ albumId }: { albumId: string }) => (
  <ActionButton
    label="앨범 나가기"
    run={() => leaveAlbum(albumId)}
    confirm={{ title: "이 앨범에서 나갈까요?", text: "앨범을 더 이상 볼 수 없고 내 기록도 고칠 수 없어요. 올린 기록은 앨범에 남으니, 원하지 않으면 먼저 지워 주세요.", label: "나가기" }}
  />
);

export const ShareAllMine = ({ albumId }: { albumId: string }) => <ActionButton label="모두 공유하기" variant="ghost" className="-mx-2 px-2 font-bold text-primary" done="이제 친구도 보고 책에 담을 수 있어요." run={() => shareAllMine(albumId)} />;

export const AllowPrinting = ({ albumId }: { albumId: string }) => <ActionButton label="모두 인쇄해도 좋아요" done="이제 친구가 종이책으로 인쇄할 수 있어요." run={() => allowPrinting(albumId)} />;

export const AskToJoin = ({ token }: { token: string }) => <ActionButton label="참여 요청하기" variant="default" size="lg" className="w-full" run={() => askToJoin(token)} />;
