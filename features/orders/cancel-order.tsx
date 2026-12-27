"use client";

import { ActionButton } from "@/features/friends/action-button";
import { cancelOrder } from "./actions";

export const CancelOrder = ({ id, title }: { id: string; title: string }) => (
  <ActionButton
    label="신청 취소"
    name={`${title} 신청 취소`}
    run={() => cancelOrder(id)}
    confirm={{ title: "이 주문을 취소할까요?", text: "책은 그대로 남아서 언제든 다시 신청할 수 있어요.", label: "주문 취소하기" }}
  />
);
