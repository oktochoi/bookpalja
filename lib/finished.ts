/** Gift links use the same kind of token as invitations; see create_gift in the migrations. */
export { isInviteToken as isGiftToken } from "@/lib/friends";
export const GIFT_MESSAGE_MAX = 200;
/** The name of someone who opened a gift without an account. */
export const GUEST_NAME = "손님";

/** "2026년 12월 27일" in Korea; written out by hand so server and browser agree. */
export function finishedDay(time: string) {
  const korea = new Date(new Date(time).getTime() + 9 * 60 * 60 * 1000);
  return `${korea.getUTCFullYear()}년 ${korea.getUTCMonth() + 1}월 ${korea.getUTCDate()}일`;
}
