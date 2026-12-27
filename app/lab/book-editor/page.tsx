import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookEditor } from "@/features/editor/book-editor";
import { labEnabled } from "@/lib/lab/enabled";
import { readAssetInfo, readBook, starterBook } from "@/lib/lab/store";

export const metadata: Metadata = { title: "책자 에디터 | 책팔자.", robots: { index: false } };

// The very files the PDF embeds, so glyph widths match.
const regular = localFont({
  src: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf",
  variable: "--font-pretendard-regular",
  display: "block",
  adjustFontFallback: false,
});
const bold = localFont({
  src: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf",
  variable: "--font-pretendard-bold",
  display: "block",
  adjustFontFallback: false,
});
const ui = localFont({
  src: [
    { path: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf", weight: "400" },
    { path: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf", weight: "700" },
  ],
});

async function Editor() {
  await connection();
  const saved = readBook();
  const document = saved?.document ?? starterBook();
  return (
    <BookEditor
      initialBook={document}
      initialRevision={saved?.revision ?? 0}
      initialAssets={await readAssetInfo(document)}
    />
  );
}

export default function BookEditorLab() {
  if (!labEnabled()) notFound();
  return (
    <div lang="ko" className={`paper ${ui.className} ${regular.variable} ${bold.variable} bg-background text-foreground`}>
      <Suspense fallback={<p className="p-6">책을 펼치는 중…</p>}>
        <Editor />
      </Suspense>
    </div>
  );
}
