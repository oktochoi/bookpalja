import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { newId } from "@/lib/new-id";
import type { BookDocument } from "@/lib/print/book";
import { type Step, applySteps, stepsBetween } from "@/lib/print/book-ops";
import type { BookState } from "@/lib/supabase/database.types";
import { withState } from "./book-state";
import { useBookSignal } from "./use-book-signal";

/** Friends see changes this often while someone is at work. */
const SAVE_MS = 600;
const PROBLEMS: Record<string, string> = {
  "signed-out": "로그인이 풀렸어요. 새 탭에서 로그인한 다음 저장을 눌러 주세요.",
  "no-book": "더 이상 이 책을 고칠 수 없어요. 책이 지워졌거나 앨범에서 나왔을 수 있어요.",
  "too-large": "한 번에 바꾼 내용이 너무 많아 저장하지 못했어요. 손글씨를 조금 줄여 주세요.",
  invalid: "저장할 수 없는 것이 책에 있어요. 방금 넣은 것을 실행 취소해 주세요.",
  full: "책이 가득 차서 저장하지 못했어요. 방금 넣은 것을 실행 취소해 주세요.",
};
const OFFLINE = "연결하지 못했어요. 연결되면 다시 저장할게요.";
type Answer = BookState & { refused?: number; shut?: number };
type Sent = { changeId: string; steps: Step[]; book: BookDocument };

/**
 * Keeps an open book the same as the stored one, in both directions. One request
 * at a time: either what changed here is sent, or what others changed is fetched;
 * the answer to both is the book as the database put it together.
 */
export function useSharedBook({ bookId, session, revision, clean, book, stored, setStored, onState, onAgain }: {
  /** Null for the lab book, which is saved as a whole. */
  bookId: string | null;
  /** This open editor, which may write in the text it holds. */
  session: string;
  revision: number;
  /** Open it with a change of its own, which takes out what may no longer be in it. */
  clean: boolean;
  book: BookDocument;
  stored: BookDocument;
  setStored: (stored: BookDocument, sent?: BookDocument) => void;
  onState: (state: Answer) => void;
  /** Listening (re)started, the page is looked at again, or somebody left. */
  onAgain: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ text: string; book: BookDocument } | null>(null);
  const [gone, setGone] = useState(false);
  // Not state: a request that ends late must see how things are then, not when it began.
  const latest = useRef({ book, stored });
  // `look`: something new may be there; `whole`: ask for all of it, not only what changed since.
  const at = useRef({ revision, heard: revision, look: false, whole: false, clean, gone: false, open: false, left: false });
  /** What was sent without an answer yet; sent again unchanged, since it may have arrived. */
  const outbox = useRef<Sent | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const hand = useRef<{ down: boolean; waiting: (() => void)[] }>({ down: false, waiting: [] });

  useLayoutEffect(() => {
    // A render from before the last answer is not the latest any more; the next one is.
    if (latest.current.stored === stored) latest.current = { book, stored };
  }, [book, stored]);

  /** One exchange with the server. False when something stays unsent. */
  async function exchange(): Promise<boolean> {
    const now = latest.current;
    if (!outbox.current && (at.current.clean || now.book !== now.stored)) {
      const steps = stepsBetween(now.stored, now.book);
      if (steps.length || at.current.clean) outbox.current = { changeId: newId(), steps, book: now.book };
      else {
        latest.current = { book: now.book, stored: now.book };
        setStored(now.book, now.book);
      }
    }
    const sent = outbox.current;
    const whole = at.current.whole;
    const since = whole ? null : at.current.revision;
    if (!sent && !whole && !at.current.look) return true;
    at.current.look = false;
    if (sent) setSaving(true);
    try {
      const response = await fetch(`/api/books/${bookId}${sent || since === null ? "" : `?since=${since}`}`, sent
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changeId: sent.changeId, session, since, steps: sent.steps }) }
        : { cache: "no-store" });
      if (!response.ok) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: string };
        // Refused for what it is: the next try starts over with what is on screen then.
        if (response.status < 500 && response.status !== 401) outbox.current = null;
        if (error === "no-book") {
          at.current.gone = true;
          setGone(true);
        }
        if (sent || error === "no-book") setProblem({ text: PROBLEMS[error ?? ""] ?? "저장하지 못했어요. 다시 시도해 주세요.", book: latest.current.book });
        return false;
      }
      const state: Answer = await response.json();
      // Nothing moves under a finger that is dragging something.
      if (hand.current.down) await new Promise<void>((resolve) => hand.current.waiting.push(resolve));
      const { book: mine, stored: known } = latest.current;
      const next = withState(whole ? null : known, state);
      if (!next) {
        if (whole) setProblem({ text: "책을 다시 불러오지 못했어요. 새로고침해 주세요.", book: latest.current.book });
        at.current.whole = true; // what was sent is stored; sending it again only asks for the result
        return false;
      }
      outbox.current = null;
      if (sent) at.current.clean = false;
      if (whole) at.current.whole = false;
      at.current.revision = state.revision;
      if (at.current.heard > state.revision) at.current.look = true;
      // Something left the album: it is off the screen now, and this takes it out of the stored book too.
      if (state.lost) at.current.clean = at.current.look = true;
      latest.current = { stored: next, book: applySteps(next, stepsBetween(sent?.book ?? known, mine)).book };
      setStored(next, sent?.book ?? known);
      setProblem(null);
      onState(state);
      return true;
    } catch {
      if (sent) setProblem({ text: OFFLINE, book: latest.current.book });
      return false;
    } finally {
      if (sent) setSaving(false);
    }
  }
  const pending = () => !!outbox.current || at.current.clean || at.current.whole || latest.current.book !== latest.current.stored;
  /** Exchanges until both sides agree. True when everything of this person is stored. */
  function sync(): Promise<boolean> {
    if (!bookId || at.current.gone) return Promise.resolve(false);
    running.current ??= (async () => {
      let ok = false;
      for (let round = 0; round < 4; round++) {
        const { whole } = at.current;
        ok = await exchange();
        if (!ok && (whole || !at.current.whole)) break;
        // On an open page the timer sends what was done meanwhile; on a closed one nothing else would.
        if (ok && !at.current.look && !at.current.whole && (at.current.open || !pending())) break;
      }
      return ok;
    })().finally(() => { running.current = null; });
    return running.current;
  }

  const send = () => { if (!hand.current.down) void sync(); };

  /** The book has this revision by now. */
  function hear(heard: number) {
    if (!(heard > at.current.revision)) return;
    at.current.heard = heard;
    at.current.look = true;
    send();
  }

  const live = useBookSignal(gone ? null : bookId, {
    onSignal: hear,
    onCheck: (again) => {
      at.current.look = true;
      // All of it when looking again: a friend taking back consent makes no new revision.
      if (again) {
        at.current.whole = true;
        onAgain();
      }
      send();
    },
  });

  const dirty = book !== stored;
  const waiting = !!bookId && dirty && !saving && !gone && problem?.book !== book;
  const sendLater = useEffectEvent(send);
  // A look for news may be under way and ends without sending; this change goes right after it.
  const sendWhenDue = useEffectEvent(() => { if (running.current) void running.current.then(send); else send(); });
  const [released, setReleased] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(sendWhenDue, SAVE_MS);
    return () => clearTimeout(timer);
  }, [waiting, released]);

  useEffect(() => {
    if (!bookId) return;
    const state = at.current;
    const pointer = hand.current;
    const { waiting: queue } = pointer;
    state.open = true;
    // Shown again after a while: what is in the book may have left the album meanwhile, which makes no new revision.
    if (state.left) state.whole = true;
    if (state.clean || state.whole) sendLater();
    const press = () => { hand.current.down = true; };
    const release = () => {
      if (!hand.current.down) return;
      hand.current.down = false;
      queue.splice(0).forEach((resolve) => resolve());
      if (state.look || state.whole) sendLater();
      setReleased((n) => n + 1);
    };
    // A list that opens over the page can swallow the end of a press; "change" follows then.
    const events = ["pointerup", "pointercancel", "change", "blur"] as const;
    window.addEventListener("pointerdown", press, true);
    for (const event of events) window.addEventListener(event, release);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      for (const event of events) window.removeEventListener(event, release);
      // Leaving by the browser's back button does not wait for the timer.
      state.open = false;
      state.left = true;
      pointer.down = false;
      queue.splice(0).forEach((resolve) => resolve());
      sendLater();
    };
  }, [bookId]);

  /** Everything on screen, now. */
  async function save(): Promise<boolean> {
    for (let round = 0; round < 3; round++) {
      if (!(await sync())) return false;
      if (!pending()) return true;
    }
    return !pending();
  }
  return { saving, problem: problem?.text ?? null, gone, live, save, hear };
}
