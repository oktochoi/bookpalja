/** Eight letters; see private.short_token in the migrations. Links from before had 64 hex digits. */
export const isInviteToken = (token: string) => /^([a-km-np-z2-9]{8}|[0-9a-f]{64})$/.test(token);

/** The invitation an address on this site leads to, if it does. */
export function inviteIn(path: string): string | null {
  const token = /^\/invite\/([^/?]+)$/.exec(path)?.[1];
  return token && isInviteToken(token) ? token : null;
}

/** "1월 3일" in Korea; written out by hand so server and browser agree. */
export function formatShortDay(time: string) {
  const korea = new Date(new Date(time).getTime() + 9 * 60 * 60 * 1000);
  return `${korea.getUTCMonth() + 1}월 ${korea.getUTCDate()}일`;
}
export function formatMoment(time: string) {
  const korea = new Date(new Date(time).getTime() + 9 * 60 * 60 * 1000);
  return `${formatShortDay(time)} ${korea.getUTCHours()}시 ${String(korea.getUTCMinutes()).padStart(2, "0")}분`;
}
