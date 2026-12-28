"use client";

import { cn } from "@/lib/utils";
import { field } from "@/components/ui/input";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

/** A link to send: copy it, or hand it to the phone's share sheet. */
export function ShareLink({ link, label, title, text }: { link: string; label: string; title: string; text: string }) {
  const fieldRef = useRef<HTMLInputElement>(null);
  const canShare = useSyncExternalStore(() => () => {}, () => "share" in navigator, () => false);
  const [note, setNote] = useState<string>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNote(undefined);
      toast("링크를 복사했어요.");
    } catch {
      // Not available on plain-http addresses and in some in-app browsers.
      fieldRef.current?.select();
      setNote("자동으로 복사하지 못했어요. 선택된 링크를 길게 눌러 복사해 주세요.");
    }
  }
  async function share() {
    try {
      await navigator.share({ title, text, url: link });
    } catch {
      // Closing the share sheet also lands here; there is nothing to report.
    }
  }
  return (
    <>
      <input ref={fieldRef} readOnly value={link} aria-label={label} onFocus={(event) => event.target.select()} className={cn(field, "mt-4 h-12 text-sm")} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="lg" onClick={copy}>링크 복사</Button>
        {canShare && <Button type="button" variant="outline" size="lg" onClick={share}>공유하기</Button>}
      </div>
      {note && <p role="status" className="mt-3 break-keep text-sm">{note}</p>}
    </>
  );
}
