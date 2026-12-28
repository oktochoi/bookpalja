"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { won } from "@/lib/orders";

type Request = {
  method: "CARD";
  amount: { currency: "KRW"; value: number };
  orderId: string;
  orderName: string;
  successUrl: string;
  failUrl: string;
};
type Toss = { (clientKey: string): { payment(options: { customerKey: string }): { requestPayment(request: Request): Promise<unknown> } }; ANONYMOUS: string };
declare global {
  interface Window { TossPayments?: Toss }
}

let loading: Promise<Toss> | null = null;
/** Only when somebody pays, so no other page talks to Toss. */
function loadToss() {
  return (loading ??= new Promise<Toss>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      loading = null;
      reject(new Error("no payment window"));
    };
    script.src = "https://js.tosspayments.com/v2/standard";
    script.onload = () => (window.TossPayments ? resolve(window.TossPayments) : fail());
    script.onerror = fail;
    document.head.append(script);
  }));
}

/** Toss is told the order number and the amount; not who ordered, nor what the book is called. */
export function PayButton({ clientKey, orderId, quantity, amount }: { clientKey: string; orderId: string; quantity: number; amount: number }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function pay() {
    setState({ busy: true });
    try {
      const toss = await loadToss();
      const page = `${location.origin}/orders/${orderId}`;
      await toss(clientKey).payment({ customerKey: toss.ANONYMOUS }).requestPayment({
        method: "CARD", amount: { currency: "KRW", value: amount }, orderId, orderName: `모아 포토북 ${quantity}권`, successUrl: `${page}/paid`, failUrl: page,
      });
      setState({});
    } catch (error) {
      const closed = /CANCEL/.test(String((error as { code?: unknown } | null)?.code ?? ""));
      setState(closed ? {} : { error: "결제창을 열지 못했어요. 잠시 후 다시 시도해 주세요." });
    }
  }
  return (
    <div>
      <Button type="button" size="lg" className="w-full" disabled={state.busy} onClick={pay}>{state.busy ? "결제창을 여는 중…" : `${won(amount)} 결제하기`}</Button>
      {state.error && <p role="alert" className="mt-2 break-keep text-sm font-bold text-destructive">{state.error}</p>}
    </div>
  );
}
