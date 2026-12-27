"use client";

import { ActionButton } from "@/features/friends/action-button";
import { logout } from "./actions";

export const LeaveGuest = () => (
  <ActionButton
    label="이 브라우저에서 나가기"
    run={async () => { await logout(); return {}; }}
    confirm={{ title: "계정 없이 나갈까요?", text: "다시 들어올 수 없고, 남긴 사진과 글을 고치거나 지울 수도 없어요. 함께 보기로 올린 기록은 앨범에 남아요.", label: "나가기" }}
  />
);
