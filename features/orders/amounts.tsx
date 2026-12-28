import { won } from "@/lib/orders";

const Line = ({ name, amount }: { name: string; amount: string }) => <div className="flex justify-between gap-4 py-1"><dt className="text-muted-foreground">{name}</dt><dd className="tabular-nums">{amount}</dd></div>;

/** `unit` and `shipping` are unknown for orders whose price an admin wrote. */
export function Amounts({ unit, quantity, shipping, total, refunded = 0 }: { unit: number | null; quantity: number; shipping: number | null; total: number; refunded?: number }) {
  return (
    <dl aria-label="금액" className="border-y py-4">
      {unit !== null && <Line name={`책 ${won(unit)} × ${quantity}권`} amount={won(unit * quantity)} />}
      {shipping !== null && <Line name="배송비" amount={shipping ? won(shipping) : "무료"} />}
      <div className="flex items-baseline justify-between gap-4 py-1 text-lg font-bold"><dt>합계</dt><dd className="tabular-nums">{won(total)}</dd></div>
      {refunded > 0 && <Line name="환불" amount={`-${won(refunded)}`} />}
    </dl>
  );
}
