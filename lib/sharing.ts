/** 64 hex digits, since whoever has a gift link may read the book; see create_gift in the migrations. */
export const isGiftToken = (token: string) => /^[0-9a-f]{64}$/.test(token);
export const GIFT_MESSAGE_MAX = 200;
/** The name of someone who opened a gift without an account. */
export const GUEST_NAME = "손님";

/** What an invitation says: on its page, in the preview a chat makes of the link, and in the message sent along. */
export const invitedTo = (owner: string, album: string) => `${owner}님이 ‘${album}’ 앨범에 초대했어요.`;

/** Who sees what, said the same way wherever somebody asks themselves that. */
export const WHO_SEES = "앨범은 승인받은 멤버만 볼 수 있어요. 올린 사진과 글은 멤버 모두가 책과 종이책에 담을 수 있어요. 책을 링크로 선물하면 받은 사람도 볼 수 있어요.";
/** The same, where something is added. */
export const WHERE_IT_GOES = "앨범 멤버 모두가 보고 책과 종이책에 담을 수 있어요. 책을 링크로 선물하면 받은 사람도 볼 수 있어요.";
