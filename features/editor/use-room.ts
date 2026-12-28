import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import type { BookRoom } from "@/lib/supabase/database.types";
import { movingSchema } from "./moving";

/** What one open editor tells the others. Ids and a position only: no names, no words, no photos. */
const hereSchema = z.object({
  session: z.uuid(),
  spread: z.string().max(64),
  part: z.string().max(64).nullable(),
  typing: z.boolean(),
  /** From the top left corner of the open sheet, 0 to 1, so that it fits every screen. */
  at: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).nullable(),
  /** What this person is dragging, until it is stored. */
  moving: movingSchema.optional(),
});
type Here = z.infer<typeof hereSchema>;
export type Peer = Omit<Here, "spread"> & { user: string; name: string; color: string; /** Null until they said so. */ spread: string | null };

/** Dark enough for white letters; the cobalt of one's own selection is left out. */
export const PEER_COLORS = ["#b4442f", "#2f7a4f", "#8a4bb0", "#93590f", "#0f7480", "#b03a74", "#5b6b1f", "#6b5a4a"];
const REPEAT_MS = 15_000;
const STILL_MS = 4_000;
/**
 * Every message goes to everyone else, so what the project's allowance has to carry
 * grows with the square of the people: about 7 a second for two, fewer for more.
 */
export const pause = (people: number) => Math.min(3000, Math.max(150, 20 * people * people));

/**
 * Who else has this book open, and what they are looking at. Nothing of this is
 * stored. Presence only says who is there, since it allows five updates in half a
 * minute; the rest is sent as short messages, and only while somebody can see them.
 */
export function useRoom(bookId: string | null, session: string, here: Omit<Here, "session" | "at">) {
  const [info, setInfo] = useState<BookRoom | null>(null);
  const [present, setPresent] = useState<Record<string, string>>({});
  const [said, setSaid] = useState<Record<string, Here>>({});
  const room = info?.room;

  const refresh = useCallback(async () => {
    if (!bookId) return;
    const { data, error } = await createClient().rpc("book_room", { target_book: bookId });
    if (!error) setInfo(data);
  }, [bookId]);

  const peers = useMemo(() => Object.entries(present).flatMap(([key, user]): Peer[] => {
    const at = info?.people.findIndex((person) => person.id === user) ?? -1;
    if (key === session || at < 0 || user === info!.me) return [];
    const { spread = null, part = null, typing = false, at: cursor = null, moving } = said[key] ?? {};
    return [{ session: key, user, name: info!.people[at].name, color: PEER_COLORS[at % PEER_COLORS.length], spread, part, typing, at: cursor, moving }];
  }), [present, said, info, session]);

  const channel = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const cursor = useRef<Here["at"]>(null);
  const timers = useRef<{ next?: ReturnType<typeof setTimeout>; still?: ReturnType<typeof setTimeout>; last: number }>({ last: 0 });
  const send = useEffectEvent(() => {
    timers.current.next = undefined;
    if (!channel.current || !Object.keys(present).some((key) => key !== session)) return;
    timers.current.last = Date.now();
    // A cursor is of use only to someone on the same spread.
    const at = peers.some((peer) => peer.spread === here.spread) ? cursor.current : null;
    void channel.current.send({ type: "broadcast", event: "here", payload: { session, ...here, at } satisfies Here });
  });
  /** Soon, and never more often than the pause; the last state always goes out. */
  const tell = useEffectEvent(() => {
    timers.current.next ??= setTimeout(send, Math.max(0, timers.current.last + pause(Object.keys(present).length) - Date.now()));
  });
  const [moves, setMoves] = useState(0);
  const point = useCallback((at: Here["at"]) => {
    if (!at && !cursor.current) return;
    cursor.current = at;
    clearTimeout(timers.current.still);
    if (at) timers.current.still = setTimeout(() => { cursor.current = null; setMoves((n) => n + 1); }, STILL_MS);
    if (!timers.current.next) setMoves((n) => n + 1);
  }, []);
  const moving = JSON.stringify(here.moving);
  useEffect(() => tell(), [here.spread, here.part, here.typing, moving, moves, present]);

  const meet = useEffectEvent((sessions: Record<string, string>) => {
    setPresent(sessions);
    setSaid((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key in sessions)));
    // Someone who joined the album after this page was opened.
    if (Object.values(sessions).some((user) => !info?.people.some((person) => person.id === user))) void refresh();
  });
  const me = info?.me;
  useEffect(() => {
    if (!bookId || !room || !me) return;
    const supabase = createClient();
    const { current: running } = timers;
    let stopped = false;
    let joined: ReturnType<typeof supabase.channel> | undefined;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      const next = supabase.channel(`room:${bookId}:${room}`, { config: { private: true, broadcast: { self: false }, presence: { key: session } } });
      joined = next
        .on("presence", { event: "sync" }, () => {
          const state = next.presenceState<{ user?: string }>();
          meet(Object.fromEntries(Object.entries(state).flatMap(([key, [first]]) => (typeof first?.user === "string" ? [[key, first.user]] : []))));
        })
        .on("broadcast", { event: "here" }, ({ payload }) => {
          const heard = hereSchema.safeParse(payload).data;
          if (heard) setSaid((all) => ({ ...all, [heard.session]: heard }));
        })
        .subscribe((status) => {
          if (stopped) return;
          channel.current = status === "SUBSCRIBED" ? next : null;
          if (status === "SUBSCRIBED") void next.track({ user: me });
          else meet({});
        });
    });
    const repeat = setInterval(() => tell(), REPEAT_MS);
    return () => {
      stopped = true;
      clearInterval(repeat);
      clearTimeout(running.next);
      clearTimeout(running.still);
      running.next = undefined;
      channel.current = null;
      setPresent({});
      if (joined) void supabase.removeChannel(joined);
    };
  }, [bookId, room, me, session]);

  return { peers, point, refresh, nameOf: (user: string) => (user === me ? null : info?.people.find((person) => person.id === user)?.name ?? "다른 멤버") };
}
