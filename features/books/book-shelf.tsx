import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { bookFonts } from "@/features/editor/fonts";
import { ElementView, albumThumb, elementTransform } from "@/features/editor/element-view";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, paintOrder } from "@/lib/print/page-schema";
import type { Database, SharedCover } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { BookMenu } from "./book-tools";

export type ShelfBook = Pick<Database["public"]["Views"]["book_shelf"]["Row"], "id" | "album_id" | "title" | "page_count" | "cover">;
export const SHELF_COLUMNS = "id,album_id,title,page_count,cover";

/** For pages outside the editor. The web version of Pretendard has the same outlines as the print font, in small pieces. */
export const PAPER_FONTS = { className: bookFonts, style: { "--font-pretendard-regular": "Pretendard Variable", "--font-pretendard-bold": "Pretendard Variable", "--cover-bold": 700 } as CSSProperties };

/** The front cover as it was designed: the right half of the first spread. */
export function FrontCover({ cover, className }: { cover: ShelfBook["cover"]; className?: string }) {
  return (
    <span className={cn(bookFonts, "relative block overflow-hidden rounded-l-[2px] rounded-r-[4px] bg-white shadow-[2px_2px_0_-0.5px_#fffefb,3px_3px_0_-0.5px_#cfcabd,0_16px_32px_-14px_rgb(39_37_45/0.45)] [aspect-ratio:148/210]", className)}>
      <svg aria-hidden viewBox={`${PAGE_WIDTH_MM} 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}`} className="block h-full w-full" style={PAPER_FONTS.style}>
        {paintOrder(cover).map((element) => (
          <g key={element.id} transform={elementTransform(element)}><ElementView element={element} photoUrl={albumThumb} /></g>
        ))}
      </svg>
      <span className="absolute inset-y-0 left-[5%] w-px bg-black/15" />
    </span>
  );
}

/** `album`: whose book it is, where books of several albums stand together. */
export function BookCard({ book, album, order }: { book: ShelfBook; album?: string; order?: { id: string; says: string | null } }) {
  const address = `/books/${book.id}/edit`;
  return (
    <div className="group">
      <Link href={address} tabIndex={-1} aria-hidden className="block">
        <FrontCover cover={book.cover} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
      </Link>
      <div className="mt-3 flex items-start justify-between gap-1">
        <Link href={address} className="min-w-0 flex-1 rounded-md pt-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <span className="block truncate font-bold">{book.title}</span>
          <span className="block truncate text-sm text-muted-foreground">{book.page_count}쪽{album && ` · ${album} 앨범`}</span>
        </Link>
        <BookMenu book={{ id: book.id, albumId: book.album_id, title: book.title }} ordered={!!order} />
      </div>
      {order?.says && <Link href={`/orders/${order.id}`} aria-label={`${book.title} 주문 보기: ${order.says}`} className="inline-flex min-h-11 items-center break-keep text-sm font-bold text-primary underline underline-offset-4">{order.says}</Link>}
    </div>
  );
}

export function SharedCard({ book }: { book: SharedCover }) {
  return (
    <Link href={book.in_album ? `/books/${book.id}` : `/read/${book.id}`} className="group block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-primary">
      <FrontCover cover={book.cover} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
      <span className="mt-4 block truncate font-bold">{book.title}</span>
      <span className="block break-keep text-sm text-muted-foreground">{book.creator_name ? `${book.creator_name}님이 ${book.in_album ? "만드는" : "선물한"} 책` : "선물받은 책"}</span>
    </Link>
  );
}
