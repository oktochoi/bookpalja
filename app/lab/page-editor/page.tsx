import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageEditor } from "@/features/editor/page-editor";
import { labEnabled } from "@/lib/lab/enabled";
import { readAssetInfo, readPage } from "@/lib/lab/store";

export const metadata: Metadata = { title: "A5 편집 기술 검증", robots: { index: false } };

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

async function Editor() {
  await connection();
  const saved = readPage();
  return (
    <PageEditor
      initialPage={saved}
      initialAssets={saved ? await readAssetInfo(saved.document) : {}}
    />
  );
}

export default function PageEditorLab() {
  if (!labEnabled()) notFound();
  return (
    <main lang="ko" className={`${regular.variable} ${bold.variable}`}>
      <Suspense fallback={<p className="p-6">불러오는 중…</p>}>
        <Editor />
      </Suspense>
    </main>
  );
}
