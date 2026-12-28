import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { Database } from "@/lib/supabase/database.types";
import { ToLibrary } from "./album-hidden";
import { Notice } from "./app-shell";
import { Button } from "./ui/button";

export const BookHidden = () => <Notice title="이 책을 볼 수 없어요." action={<ToLibrary />}>지워졌거나 나에게 공개되지 않은 책이에요.</Notice>;

/** `what`: "주문은". For pages only a book's maker may use: says so to the album's other people, and nothing more to anyone else. */
export async function MakerOnly({ supabase, bookId, what }: { supabase: SupabaseClient<Database>; bookId: string; what: string }) {
  const { data: book } = await supabase.rpc("read_album_book", { target_book: bookId });
  if (!book) return <BookHidden />;
  return (
    <Notice title={`${what} 책을 만든 사람이 할 수 있어요.`} action={<Button asChild variant="outline" size="lg"><Link href={`/books/${bookId}`}>책 보기</Link></Button>}>
      이 책은 {book.creator_name}님이 만들었어요.
    </Notice>
  );
}
