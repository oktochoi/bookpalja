"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { checkPayment } from "./actions";

/** For a payment or refund whose answer was lost: asks once by itself, then when pressed. */
export function CheckPayment({ orderId, refunding }: { orderId: string; refunding: boolean }) {
  const router = useRouter();
  const asked = useRef(false);
  const [waiting, setWaiting] = useState(false);
  const [pending, start] = useTransition();
  const ask = () => start(async () => {
    const { outcome } = await checkPayment(orderId).catch(() => ({ outcome: "waiting" as const }));
    setWaiting(outcome === "waiting");
    if (outcome !== "waiting") router.refresh();
  });
  const askRef = useRef(ask);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    askRef.current();
  }, []);
  return (
    <div className="rounded-[10px] bg-secondary p-4">
      <p role="status" className="break-keep font-bold">{refunding ? "환불" : "결제"} 결과를 {waiting && !pending ? "아직 받지 못했어요." : "확인하고 있어요."}</p>
      {!refunding && <p className="mt-1 break-keep text-sm text-muted-foreground">결과가 나올 때까지 다시 결제하지 마세요.</p>}
      <Button type="button" variant="outline" className="mt-3" disabled={pending} onClick={ask}>{pending ? "확인하는 중…" : "다시 확인"}</Button>
    </div>
  );
}
