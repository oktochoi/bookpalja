import type { Defaults } from "@/lib/consent";
import type { Sharing } from "@/lib/memories";
import { cn } from "@/lib/utils";

/** An album is shared by everyone in it, also for printing. Only gifts to people outside start with what the writer answered; null when it was not kept. */
export const shared = (answers: Pick<Defaults, "gift"> | null): Sharing => ({
  visibility: "members", digital_consent: true, print_consent: true, ...(answers?.gift !== undefined && { gift_consent: answers.gift }),
});
export const whereItGoes = ({ gift_consent }: Sharing) =>
  `앨범 멤버가 만드는 책과 종이책에 들어가요. ${gift_consent === false ? "앨범 밖으로 보내는 선물에는 보이지 않아요." : "선물 링크를 받은 사람도 볼 수 있어요."}`;

export const Check = ({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (on: boolean) => void; className?: string }) => (
  <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2.5", className)}>
    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span className="break-keep">{label}</span>
  </label>
);

/** People outside the album see it only when its writer says so: see ADR-037 and ADR-044. */
export const GiftCheck = ({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) => <Check label="선물 링크로 보여도 돼요" checked={checked} onChange={onChange} />;

/** `kept`: as it is now. What was written before everything was shared is only opened by its writer. */
export function SharingFields({ value, kept, onChange, disabled }: { value: Sharing; kept: Sharing; onChange: (value: Sharing) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className="text-sm disabled:opacity-50">
      <legend className="sr-only">함께 쓰기</legend>
      {!kept.digital_consent && <Check label="앨범 멤버와 함께 보고 책과 종이책에 담기" checked={value.digital_consent} onChange={(on) => onChange(on ? shared({ gift: value.gift_consent }) : kept)} />}
      {kept.digital_consent && !kept.print_consent && <Check label="다른 멤버의 종이책에도 담기" checked={value.print_consent} onChange={(print_consent) => onChange({ ...value, print_consent })} />}
      {value.digital_consent && value.gift_consent !== undefined && <GiftCheck checked={value.gift_consent} onChange={(gift_consent) => onChange({ ...value, gift_consent })} />}
    </fieldset>
  );
}
