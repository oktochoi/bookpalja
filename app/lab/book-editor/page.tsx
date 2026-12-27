import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookEditor } from "@/features/editor/book-editor";
import { editorFonts } from "@/features/editor/fonts";
import { labEnabled } from "@/lib/lab/enabled";
import { readAssetInfo, readBook, starterBook } from "@/lib/lab/store";

export const metadata: Metadata = { title: "책자 에디터", robots: { index: false } };

async function Editor() {
  await connection();
  const saved = readBook();
  const document = saved?.document ?? starterBook();
  return (
    <BookEditor
      saveUrl="/api/lab/book"
      pdfUrl="/api/lab/pdf"
      initialBook={document}
      initialRevision={saved?.revision ?? 0}
      initialAssets={await readAssetInfo(document)}
    />
  );
}

export default function BookEditorLab() {
  if (!labEnabled()) notFound();
  return (
    <div lang="ko" className={`paper ${editorFonts} bg-background text-foreground`}>
      <Suspense fallback={<p className="p-6">책을 펼치는 중…</p>}>
        <Editor />
      </Suspense>
    </div>
  );
}
