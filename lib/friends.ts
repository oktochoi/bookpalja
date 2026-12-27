/** Invitation tokens are 64 hex digits; see create_invite in the migrations. */
export const isInviteToken = (token: string) => /^[0-9a-f]{64}$/.test(token);

/** "1월 3일" in Korea; written out by hand so server and browser agree. */
export function formatShortDay(time: string) {
  const korea = new Date(new Date(time).getTime() + 9 * 60 * 60 * 1000);
  return `${korea.getUTCMonth() + 1}월 ${korea.getUTCDate()}일`;
}
export function formatMoment(time: string) {
  const korea = new Date(new Date(time).getTime() + 9 * 60 * 60 * 1000);
  return `${formatShortDay(time)} ${korea.getUTCHours()}시 ${String(korea.getUTCMinutes()).padStart(2, "0")}분`;
}
