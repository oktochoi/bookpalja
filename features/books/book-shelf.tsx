import Link from "next/link";
import type { CSSProperties } from "react";
import { ElementView, albumThumb, elementTransform } from "@/features/editor/element-view";
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM, paintOrder } from "@/lib/print/page-schema";
import { finishedDay } from "@/lib/finished";
import type { Database, FinishedCover } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { BookMenu } from "./book-tools";

export type ShelfBook = Pick<Database["public"]["Views"]["book_shelf"]["Row"], "id" | "album_id" | "title" | "page_count" | "cover">;
export const SHELF_COLUMNS = "id,album_id,title,page_count,cover";

/** The front cover as it was designed: the right half of the first spread. */
export function FrontCover({ cover, className }: { cover: ShelfBook["cover"]; className?: string }) {
  // The UI font has the same outlines as the print font and is already loaded.
  const fonts = { "--font-pretendard-regular": "Pretendard Variable", "--font-pretendard-bold": "Pretendard Variable", "--cover-bold": 700 } as CSSProperties;
  return (
    <span className={cn("relative block overflow-hidden rounded-l-[2px] rounded-r-[4px] bg-white shadow-[2px_2px_0_-0.5px_#fffefb,3px_3px_0_-0.5px_#cfcabd,0_16px_32px_-14px_rgb(34_36_31/0.45)] [aspect-ratio:148/210]", className)}>
      <svg aria-hidden viewBox={`${PAGE_WIDTH_MM} 0 ${PAGE_WIDTH_MM} ${PAGE_HEIGHT_MM}`} className="block h-full w-full" style={fonts}>
        {paintOrder(cover).map((element) => (
          <g key={element.id} transform={elementTransform(element)}><ElementView element={element} photoUrl={albumThumb} /></g>
        ))}
      </svg>
      <span className="absolute inset-y-0 left-[5%] w-px bg-black/15" />
    </span>
  );
}

export function BookCard({ book }: { book: ShelfBook }) {
  const address = `/books/${book.id}/edit`;
  return (
    <div className="group">
      <Link href={address} tabIndex={-1} aria-hidden className="block">
        <FrontCover cover={book.cover} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
      </Link>
      <div className="mt-3 flex items-start justify-between gap-1">
        <Link href={address} className="min-w-0 flex-1 rounded-md pt-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <span className="block truncate font-bold">{book.title}</span>
          <span className="text-sm text-muted-foreground">{book.page_count}쪽 · 이어서 만들기</span>
        </Link>
        <BookMenu book={{ id: book.id, albumId: book.album_id, title: book.title }} />
      </div>
    </div>
  );
}

export function FinishedCard({ book }: { book: FinishedCover }) {
  return (
    <Link href={`/finished/${book.id}`} className="group block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-primary">
      <FrontCover cover={book.cover} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
      <span className="mt-4 block truncate font-bold">{book.title}</span>
      <span className="block break-keep text-sm text-muted-foreground">{book.mine ? `${finishedDay(book.created_at)} 완성` : `${book.creator_name}님이 만든 책`}</span>
    </Link>
  );
}
