// Written by hand to match supabase/migrations. Replace with
// `supabase gen types typescript` once the migrations run on a real project.
type Timestamps = { created_at: string; updated_at: string };
type Purpose = "daily" | "club" | "travel" | "gift";
type CoverColor = "cobalt" | "coral" | "butter" | "sage";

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
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
