// Written by hand to match supabase/migrations. Replace with
// `supabase gen types typescript` once the migrations run on a real project.
import type { BookDocument } from "@/lib/print/book";
import type { Step } from "@/lib/print/book-ops";
import type { PageElement } from "@/lib/print/page-schema";

type Timestamps = { created_at: string; updated_at: string };
type Purpose = "daily" | "travel" | "couple" | "friends" | "school" | "club" | "gift" | "faith" | "game" | "anniversary" | "diary" | "other";
type CoverColor = "cobalt" | "navy" | "sky" | "lavender" | "blush" | "coral" | "wine" | "butter" | "ivory" | "sage" | "forest" | "charcoal";
type CoverStyle = "classic" | "photo" | "polaroid" | "full" | "collage" | "custom";
/** Only of the "custom" design. */
export type CoverLayout = { title: "top" | "middle" | "bottom"; align: "left" | "center"; photo: "none" | "window" | "circle" | "full" };

export type InviteInfo = {
  album_id: string;
  title: string;
  cover_color: CoverColor;
  owner_name: string;
  /** This database keeps what people answer about printing and gifts; absent before that SQL. */
  asks?: true;
  my_status: "pending" | "approved" | "blocked" | null;
};

type MemoryFeedRow = {
  id: string;
  album_id: string;
  author_id: string;
  author_name: string | null;
  caption: string;
  occurred_on: string | null;
  visibility: "private" | "members";
  revision: number;
  created_at: string;
  photos: { id: string; width: number; height: number }[];
  digital_consent: boolean;
  print_consent: boolean;
  /** May the person asking put this in a book, or print it? */
  book_ok: boolean;
  print_ok: boolean;
};

/** `creator_name`: who made the gift; null when that is not known. */
export type SharedBook = { title: string; creator_name: string | null; updated_at: string; document: BookDocument; /** The book itself, for its maker only. */ my_book: string | null };
/** `in_album`: a book of an album you are in, by its own id; otherwise one you were given, by the id of its copy. */
export type SharedCover = { id: string; title: string; creator_name: string | null; in_album: boolean; cover: PageElement[] };
export type AlbumBook = { album_id: string; title: string; creator_name: string; mine: boolean; document: unknown; /** Changes with anything this reader sees. */ version: string };
/** A book for an editor, in full or what changed since a revision. Parts are checked when they are read. */
export type BookState = {
  revision: number;
  title: string;
  album_id: string;
  mine: boolean;
  order: string[];
  spreads: { id: string; elements: unknown[] }[];
  assets: Record<string, { width: number; height: number }>;
  /** Parts that may no longer be in the book; only when all of it was asked for. */
  lost: number | null;
};
/** Where people in the same book see each other; `room` changes when someone leaves the album. */
export type BookRoom = { room: string; me: string; people: { id: string; name: string }[] };
export type BookSharing = {
  shared_id: string | null;
  friends: number;
  has_gift: boolean;
  gift_until: string | null;
  readers: number;
  /** Changed since it was last sent. */
  outdated: boolean;
  /** Who ended the last link, if someone did. Absent before that SQL, like the next one. */
  ended?: "maker" | "owner" | "left" | null;
  /** In the book, but left out of a gift. */
  withheld?: { memory_id: string; asset_id: string | null; author_name: string }[];
};
export type AlbumGift = {
  book_id: string;
  title: string;
  creator_id: string;
  gift: { maker_name: string | null; created_at: string; /** Null when nobody new can open it. */ until: string | null; readers: number } | null;
};
export type PrintAsk = { book_id: string; title: string; asked_by: string; memories: number; photos: string[] };
export type GiftInfo = { title: string; from_name: string | null; message: string; opened: string | null };

export type OrderStatus = "unpaid" | "requested" | "confirmed" | "printing" | "shipped" | "delivered" | "canceled";
type PrintOrderRow = {
  id: string;
  orderer_id: string | null;
  orderer_name: string;
  book_id: string | null;
  book_title: string;
  page_count: number;
  file_path: string;
  quantity: number;
  recipient: string;
  phone: string;
  postcode: string;
  address: string;
  address_detail: string;
  request_note: string;
  status: OrderStatus;
  price_won: number | null;
  tracking: string;
  message: string;
  order_no: string;
  payment_way: "quote" | "transfer" | "card";
  unit_won: number | null;
  shipping_won: number | null;
  paid_at: string | null;
  refunded_won: number;
  cancel_asked_at: string | null;
  cancel_reason: string;
} & Timestamps;
type ShopRow = { id: boolean; selling: boolean; book_won: number | null; base_pages: number; sheet_won: number; shipping_won: number; free_from_won: number | null; bank_account: string; updated_at: string };
type OrderArgs = { order_id: string; target_book: string; print_file: string } & Pick<PrintOrderRow, "quantity" | "recipient" | "phone" | "postcode" | "address" | "address_detail" | "request_note">;

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string } & Timestamps;
        Insert: never;
        Update: { display_name?: string };
        Relationships: [];
      };
      albums: {
        Row: {
          id: string;
          owner_id: string;
          title: string;
          purpose: Purpose | null;
          cover_color: CoverColor;
          status: "open" | "closed" | "archived";
          closes_on: string | null;
          /** In the owner's words, for the category "other". */
          custom_category: string | null;
          cover_style: CoverStyle;
          cover_layout: CoverLayout | null;
          cover_photos: string[];
        } & Timestamps;
        Insert: { id?: string; title: string; purpose?: Purpose | null; custom_category?: string | null; cover_color?: CoverColor; closes_on?: string | null };
        Update: { title?: string; purpose?: Purpose | null; custom_category?: string | null; cover_color?: CoverColor; closes_on?: string | null };
        Relationships: [];
      };
      album_members: {
        Row: {
          album_id: string;
          user_id: string;
          role: "owner" | "member";
          status: "pending" | "approved" | "rejected" | "revoked";
          approved_at: string | null;
          changed_at: string;
          created_at: string;
          /** What was answered when joining; null when never asked. */
          print_default: boolean | null;
          gift_default: boolean | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      assets: {
        Row: {
          id: string;
          album_id: string;
          uploader_id: string;
          width: number;
          height: number;
          byte_size: number;
          status: "pending" | "ready";
          created_at: string;
        };
        Insert: { id: string; album_id: string; width: number; height: number; byte_size: number };
        Update: { status: "ready" };
        Relationships: [];
      };
      books: {
        Row: { id: string; album_id: string; creator_id: string; title: string; document: BookDocument; revision: number } & Timestamps;
        Insert: { id: string; album_id: string; title: string; document: BookDocument };
        Update: { title?: string }; // pages change through change_book only
        Relationships: [];
      };
      print_orders: {
        Row: PrintOrderRow;
        Insert: never;
        Update: Partial<Pick<PrintOrderRow, "status" | "price_won" | "tracking" | "message">>;
        Relationships: [];
      };
      shop_settings: { Row: ShopRow; Insert: never; Update: Partial<Omit<ShopRow, "id" | "updated_at">>; Relationships: [] };
      /** Written only by begin_payment, record_payment and begin_refund. */
      print_payments: {
        Row: { id: string; order_id: string; payment_key: string; amount_won: number; status: "confirming" | "done" | "failed" | "refunding" | "canceled"; method: string; receipt_url: string | null; canceled_won: number; approved_at: string | null } & Timestamps;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      print_order_events: {
        Row: { id: number; order_id: string; what: "status" | "price" | "paid" | "refunded" | "cancel_asked"; detail: string; actor_name: string | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** Every time an admin got the PDF of an order; written by open_print_file. */
      print_file_opens: {
        Row: { id: number; order_id: string; opened_by: string | null; opener_name: string; opened_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      album_invites: {
        Row: { album_id: string; expires_at: string; /** Null for links made before they were kept. */ link: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      memories: {
        Row: Omit<MemoryFeedRow, "author_name" | "photos" | "book_ok" | "print_ok"> & { updated_at: string; /** Null: written when one notice covered the album and gifts. */ gift_consent: boolean | null };
        Insert: never;
        Update: Partial<Pick<MemoryFeedRow, "caption" | "occurred_on" | "visibility" | "digital_consent" | "print_consent">> & { gift_consent?: boolean };
        Relationships: [];
      };
      memory_assets: {
        Row: { memory_id: string; asset_id: string; album_id: string; position: number };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      print_asks: {
        Row: { book_id: string; memory_id: string; album_id: string; author_id: string; asked_by: string; declined: boolean; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      gift_asks: {
        Row: { book_id: string; memory_id: string; album_id: string; author_id: string; asked_by: string; declined: boolean; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      memory_feed: { Row: MemoryFeedRow; Relationships: [] };
      book_shelf: {
        Row: { id: string; album_id: string; title: string; created_at: string; updated_at: string; page_count: number; cover: PageElement[] };
        Relationships: [];
      };
    };
    Functions: {
      create_memory: {
        Args: { memory_id: string; target_album: string; caption: string; occurred_on: string | null; asset_ids: string[]; visibility: "private" | "members"; digital_consent: boolean; print_consent: boolean; gift_consent?: boolean };
        Returns: undefined;
      };
      /** The new revision, or null when `seen` is not the latest any more. */
      change_memory: {
        Args: { target_memory: string; seen: number; asset_ids: string[]; caption: string; occurred_on: string | null; visibility: "private" | "members"; digital_consent: boolean; print_consent: boolean; gift_consent?: boolean };
        Returns: number | null;
      };
      create_invite: { Args: { target_album: string }; Returns: string };
      invite_info: { Args: { token: string }; Returns: InviteInfo | null };
      /** Takes away what is yours; answers with the photos whose files are still there. */
      close_account: { Args: Record<never, never>; Returns: string[] };
      delete_account: { Args: Record<never, never>; Returns: undefined };
      join_album: { Args: { token: string; print_ok?: boolean; gift_ok?: boolean }; Returns: undefined };
      set_my_defaults: { Args: { target_album: string; print_ok: boolean; gift_ok: boolean }; Returns: undefined };
      album_gifts: { Args: { target_album: string }; Returns: AlbumGift[] };
      see_album: { Args: { target_album: string }; Returns: undefined };
      /** Albums with memories of others since the last look. */
      album_news: { Args: Record<never, never>; Returns: { album_id: string; fresh: number }[] };
      ask_to_print: { Args: { target_book: string }; Returns: number };
      asked_of_me: { Args: { target_album: string }; Returns: PrintAsk[] };
      answer_print_ask: { Args: { target_book: string; allow: boolean }; Returns: undefined };
      ask_for_gift: { Args: { target_book: string }; Returns: number };
      gifts_asked_of_me: { Args: { target_album: string }; Returns: PrintAsk[] };
      answer_gift_ask: { Args: { target_book: string; allow: boolean }; Returns: undefined };
      /** Albums that said no, or that the person was taken out of. */
      my_answers: { Args: Record<never, never>; Returns: { album_id: string; title: string; answer: "rejected" | "removed" }[] };
      forget_answer: { Args: { target_album: string }; Returns: undefined };
      decide_member: { Args: { target_album: string; target_user: string; decision: "approved" | "rejected" | "revoked" }; Returns: boolean };
      leave_album: { Args: { target_album: string }; Returns: boolean };
      am_i_admin: { Args: Record<never, never>; Returns: boolean };
      place_order: {
        Args: OrderArgs;
        Returns: undefined;
      };
      /** `expected_won` is what was on screen; the database counts again. */
      buy_book: { Args: OrderArgs & { payment_way: "card" | "transfer"; expected_won: number }; Returns: undefined };
      ask_to_cancel: { Args: { target_order: string; reason: string }; Returns: boolean };
      mark_paid: { Args: { target_order: string }; Returns: boolean };
      mark_refunded: { Args: { target_order: string }; Returns: boolean };
      begin_refund: { Args: { target_order: string }; Returns: { payment_id: string; payment_key: string; amount: number } | null };
      begin_payment: { Args: { server_key: string; target_order: string; payment_key: string; amount: number }; Returns: "go" | "done" | "busy" | "no" };
      record_payment: {
        Args: { server_key: string; payment_key: string; target_order: string; amount: number; state: "done" | "failed"; method: string; receipt_url: string | null; approved_at: string | null; canceled: number };
        Returns: boolean;
      };
      open_print_file: { Args: { target_order: string }; Returns: string };
      cancel_order: { Args: { target_order: string }; Returns: boolean };
      publish_book: { Args: { target_book: string }; Returns: string };
      album_book_version: { Args: { target_book: string }; Returns: string | null };
      book_state: { Args: { target_book: string; since: number | null }; Returns: BookState | null };
      change_book: { Args: { target_book: string; this_change: string; steps: Step[]; since: number | null; this_session: string }; Returns: BookState & { refused: number; /** Left out because someone else is typing there. */ shut: number } };
      /** Kinds of parts a book can hold in this database. */
      album_cover_styles: { Args: Record<string, never>; Returns: CoverStyle[] };
      set_album_cover: { Args: { target_album: string; style: CoverStyle; layout: CoverLayout | null; photos: string[] }; Returns: undefined };
      book_part_types: { Args: Record<string, never>; Returns: string[] };
      book_room: { Args: { target_book: string }; Returns: BookRoom | null };
      hold_text: { Args: { target_book: string; part: string; this_session: string }; Returns: { held: boolean; by: string; revision: number } };
      release_text: { Args: { target_book: string; part: string; this_session: string }; Returns: undefined };
      read_album_book: { Args: { target_book: string }; Returns: AlbumBook | null };
      book_sharing: { Args: { target_book: string }; Returns: BookSharing | null };
      read_shared_book: { Args: { target: string }; Returns: SharedBook | null };
      shared_shelf: { Args: { only_album?: string }; Returns: SharedCover[] };
      create_gift: { Args: { target_book: string; message: string }; Returns: string };
      take_back_gift: { Args: { target_book: string }; Returns: undefined };
      gift_info: { Args: { token: string }; Returns: GiftInfo | null };
      open_gift: { Args: { token: string }; Returns: string };
      can_see_photo: { Args: { target_asset: string }; Returns: boolean };
      my_requests: { Args: Record<never, never>; Returns: { album_id: string; title: string; /** Absent before that SQL. */ cover_color?: CoverColor; owner_name?: string }[] };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
