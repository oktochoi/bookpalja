/** 64 hex digits, since whoever has a gift link may read the book; see create_gift in the migrations. */
export const isGiftToken = (token: string) => /^[0-9a-f]{64}$/.test(token);
export const GIFT_MESSAGE_MAX = 200;
/** The name of someone who opened a gift without an account. */
export const GUEST_NAME = "손님";
