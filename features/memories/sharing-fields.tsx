import type { Defaults } from "@/lib/consent";
import type { Sharing } from "@/lib/memories";
import { cn } from "@/lib/utils";

/** An album is shared by everyone in it. Printing and gifts start with what the writer answered for this album; null when it was not kept. */
export const shared = (answers: Defaults | null): Sharing => ({
  visibility: "members", digital_consent: true, print_consent: answers?.print ?? false, ...(answers?.gift !== undefined && { gift_consent: answers.gift }),
});

export const Check = ({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (on: boolean) => void; className?: string }) => (
  <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2.5", className)}>
    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span className="break-keep">{label}</span>
  </label>
);

/** The two things that are asked for apart from sharing with the album. `all`: about everything from now on, not one memory. */
export function PermissionChecks({ value, onChange, all = false }: { value: Defaults; onChange: (value: Defaults) => void; all?: boolean }) {
  return (
    <>
      <Check label={all ? "내가 올린 사진을 이 앨범의 종이책에 담아도 좋아요." : "이 앨범의 종이책에 담아도 좋아요."} checked={value.print} onChange={(print) => onChange({ ...value, print })} />
      {value.gift !== undefined && <Check label="책을 링크로 선물할 때 보여도 좋아요." checked={value.gift} onChange={(gift) => onChange({ ...value, gift })} />}
    </>
  );
}

/** `kept`: what was written when it could still be kept from the others is only opened by its writer. */
export function SharingFields({ value, kept, onChange, disabled }: { value: Sharing; kept?: Sharing; onChange: (value: Sharing) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className="text-sm disabled:opacity-50">
      <legend className="sr-only">함께 쓰기</legend>
      {kept && !kept.digital_consent && <Check label="앨범 멤버와 함께 보고 책에 담기" checked={value.digital_consent} onChange={(on) => onChange(on ? shared({ print: false, gift: value.gift_consent }) : kept)} />}
      {value.digital_consent && (
        <>
          <p className="break-keep leading-relaxed text-muted-foreground">앨범 멤버 모두가 보고 책에 담을 수 있어요.{value.gift_consent === undefined && " 책을 선물하면 받은 사람도 볼 수 있어요."}</p>
          <div className="mt-1">
            <PermissionChecks value={{ print: value.print_consent, gift: value.gift_consent }} onChange={({ print, gift }) => onChange({ ...value, print_consent: print, ...(gift !== undefined && { gift_consent: gift }) })} />
          </div>
        </>
      )}
    </fieldset>
  );
}
