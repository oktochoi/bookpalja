"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { newId } from "@/lib/new-id";
import { MAX_QUANTITY, won } from "@/lib/orders";
import { type Prices, priceOf } from "@/lib/prices";
import { type OrderState, type Seen, placeOrder } from "./actions";
import { Amounts } from "./amounts";

/** Next keeps a visited form alive when you leave; a new visit is a new order. */
type Props = { bookId: string; way: Seen["way"]; /** Null when the price is told later. */ prices: Prices | null; pages: number; /** Of the book that was checked. */ revision: number };
export function OrderForm(props: Props) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ bookId, way, prices, pages, revision }: Props) {
  const router = useRouter();
  const [quantity, setQuantity] = useState("1");
  const count = Number(quantity);
  const price = prices && Number.isInteger(count) && count >= 1 && count <= MAX_QUANTITY ? priceOf(prices, pages, count) : null;
  const idRef = useRef<string | null>(null);
  const [{ error, fields = {} }, setState] = useState<OrderState>({});
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    // Not a form action: React would clear what was typed after an error.
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result: OrderState = (await placeOrder(bookId, (idRef.current ??= newId()), { way, total: price?.total ?? null, revision }, form).catch(() => ({ error: "연결이 끊겼어요. 다시 눌러 주세요. 두 번 주문되지 않아요." }))) ?? {};
      setState(result);
      if (result.changed) router.refresh();
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <TextField className="w-32" label="몇 권" name="quantity" type="number" inputMode="numeric" min={1} max={MAX_QUANTITY} value={quantity} onChange={(event) => setQuantity(event.target.value)} error={fields.quantity} />
      {price && prices && <Amounts unit={price.unit} quantity={count} shipping={price.shipping} total={price.total} />}
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <TextField label="받는 사람" name="recipient" autoComplete="name" maxLength={30} error={fields.recipient} />
        <TextField label="연락처" name="phone" type="tel" autoComplete="tel" placeholder="010-1234-5678" error={fields.phone} />
      </div>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <TextField className="max-sm:w-40" label="우편번호" name="postcode" inputMode="numeric" autoComplete="postal-code" maxLength={5} error={fields.postcode} />
        <TextField label="주소" name="address" autoComplete="street-address" maxLength={120} error={fields.address} />
      </div>
      <TextField label="상세 주소 (선택)" name="address_detail" autoComplete="address-line2" maxLength={80} placeholder="동, 호수" error={fields.address_detail} />
      <div>
        <label htmlFor="request_note" className="text-sm font-bold">남길 말 (선택)</label>
        <textarea id="request_note" name="request_note" rows={2} maxLength={300} className="mt-2 w-full rounded-[10px] border bg-card p-3 text-base" />
      </div>
      <div className="border-t pt-5 text-sm leading-relaxed">
        <p className="break-keep text-muted-foreground">받는 사람, 연락처, 주소와 지금 모습의 인쇄용 책 파일이 모아 관리자에게 전달돼요. 주문 확인, 제작, 배송에만 쓰고, 제작과 배송에 필요한 만큼 인쇄소와 택배사에 전해요.</p>
        {way === "card" && <p className="mt-2 break-keep text-muted-foreground">결제는 토스페이먼츠에서 해요. 카드 정보는 모아에 저장되지 않아요.</p>}
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 font-bold">
          <input type="checkbox" name="agree" className="size-5 accent-primary" aria-invalid={!!fields.agree} />위 내용에 동의해요.
        </label>
        {way !== "quote" && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 break-keep font-bold">
            <input type="checkbox" name="no_return" className="size-5 shrink-0 accent-primary" aria-invalid={!!fields.no_return} />주문에 맞춰 만드는 책이라, 제작을 시작한 뒤에는 취소할 수 없는 것을 확인했어요.
          </label>
        )}
        {fields.no_return && <p className="text-destructive">{fields.no_return}</p>}
        {fields.agree && <p className="text-destructive">{fields.agree}</p>}
      </div>
      {error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>}
      <p className="break-keep font-bold">{way === "quote" ? "신청한" : "주문한"} 뒤에 고친 내용은 들어가지 않아요.</p>
      <Button size="lg" className="w-full px-10 md:w-auto" disabled={pending}>{pending ? "인쇄 파일을 만드는 중…" : way === "quote" ? "주문 신청하기" : price ? `${won(price.total)} 주문하기` : "주문하기"}</Button>
    </form>
  );
}
