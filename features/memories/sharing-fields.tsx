import type { Sharing } from "@/lib/memories";

/** An album is shared by everyone in it: whatever is new can be seen and put in books by all. */
export const SHARED: Sharing = { visibility: "members", digital_consent: true, print_consent: false };

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span className="break-keep">{label}</span>
  </label>
);

/** `kept`: what was written when it could still be kept from the others is only opened by its writer. */
export function SharingFields({ value, kept, onChange, disabled }: { value: Sharing; kept?: Sharing; onChange: (value: Sharing) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className="text-sm disabled:opacity-50">
      <legend className="sr-only">함께 쓰기</legend>
      {kept && !kept.digital_consent && <Check label="앨범 친구와 함께 보고 책에 담기" checked={value.digital_consent} onChange={(on) => onChange(on ? SHARED : kept)} />}
      {value.digital_consent && (
        <>
          <p className="break-keep leading-relaxed text-muted-foreground">앨범 친구 모두가 보고 책에 담을 수 있어요. 책을 선물하면 받은 사람도 볼 수 있어요.</p>
          <div className="mt-1"><Check label="친구가 종이책으로 인쇄해도 좋아요." checked={value.print_consent} onChange={(print_consent) => onChange({ ...value, print_consent })} /></div>
        </>
      )}
    </fieldset>
  );
}
