"use client";

import { ActionButton } from "@/features/friends/action-button";
import { finishBook } from "./actions";

export const FinishButton = ({ bookId, revision }: { bookId: string; revision: number }) => (
  <ActionButton label="이 책 완성하기" variant="default" className="h-12 w-full px-8 text-base font-bold md:w-auto" run={() => finishBook(bookId, revision)} />
);
