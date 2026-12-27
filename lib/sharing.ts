/** Gift links use the same kind of token as invitations; see create_gift in the migrations. */
export { isInviteToken as isGiftToken } from "@/lib/friends";
export const GIFT_MESSAGE_MAX = 200;
/** The name of someone who opened a gift without an account. */
export const GUEST_NAME = "손님";
