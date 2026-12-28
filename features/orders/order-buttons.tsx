"use client";

import { ActionButton } from "@/features/friends/action-button";
import { cancelOrder, confirmDeposit, confirmPaidBack, refundByAdmin } from "./actions";

/** `refund`: what goes back to the card, when it was paid. */
export const CancelOrder = ({ id, refund }: { id: string; refund: string | null }) => (
  <ActionButton
    label="주문 취소"
    variant="link"
    className="px-2 text-foreground"
    run={() => cancelOrder(id)}
    confirm={{ title: "이 주문을 취소할까요?", text: refund ? `결제한 ${refund}을 카드로 돌려드려요. 책은 그대로 남아요.` : "책은 그대로 남아서 언제든 다시 주문할 수 있어요.", label: "주문 취소하기" }}
  />
);
export const ConfirmDeposit = ({ id, amount }: { id: string; amount: string }) => (
  <ActionButton label="입금 확인" variant="default" run={() => confirmDeposit(id)} done="입금으로 표시했어요." confirm={{ title: `${amount}이 입금됐나요?`, text: "표시한 뒤에는 되돌릴 수 없고, 취소하려면 환불해야 해요.", label: "입금 확인", tone: "default" }} />
);
export const RefundOrder = ({ id, amount, card }: { id: string; amount: string; card: boolean }) => (
  <ActionButton
    label="환불하고 취소"
    run={() => (card ? refundByAdmin(id) : confirmPaidBack(id))}
    done="환불했어요."
    confirm={card
      ? { title: `${amount}을 환불할까요?`, text: "카드 결제를 바로 취소하고 주문도 취소해요. 되돌릴 수 없어요.", label: "환불하고 취소" }
      : { title: `${amount}을 돌려보냈나요?`, text: "모아에서 송금하지 않아요. 구매자 계좌로 보낸 다음 눌러 주세요. 주문도 취소돼요.", label: "환불 완료" }}
  />
);
