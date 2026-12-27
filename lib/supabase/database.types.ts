// Written by hand to match supabase/migrations. Replace with
// `supabase gen types typescript` once the migrations run on a real project.
type Timestamps = { created_at: string; updated_at: string };
type Purpose = "daily" | "club" | "travel" | "gift";
type CoverColor = "cobalt" | "coral" | "butter" | "sage";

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
};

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
        } & Timestamps;
        Insert: { id?: string; title: string; purpose?: Purpose | null; cover_color?: CoverColor; closes_on?: string | null };
        Update: { title?: string; purpose?: Purpose | null; cover_color?: CoverColor; closes_on?: string | null };
        Relationships: [];
      };
      album_members: {
        Row: {
          album_id: string;
          user_id: string;
          role: "owner" | "member";
          status: "pending" | "approved" | "rejected" | "revoked";
          approved_at: string | null;
          created_at: string;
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
      memories: {
        Row: Omit<MemoryFeedRow, "author_name" | "photos"> & { updated_at: string };
        Insert: never;
        Update: { caption?: string; occurred_on?: string | null };
        Relationships: [];
      };
    };
    Views: { memory_feed: { Row: MemoryFeedRow; Relationships: [] } };
    Functions: {
      create_memory: {
        Args: { memory_id: string; target_album: string; caption: string; occurred_on: string | null; asset_ids: string[] };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
