import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { labEnabled } from "@/lib/lab/enabled";

export const metadata: Metadata = { title: "와이어프레임 | 책팔자.", robots: { index: false } };

const pretendard = localFont({
  src: [
    { path: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Regular.ttf", weight: "400" },
    { path: "../../../assets/fonts/pretendard-1.3.9/Pretendard-Bold.ttf", weight: "700" },
  ],
});

export default function WireframeLayout({ children }: { children: React.ReactNode }) {
  if (!labEnabled()) notFound();
  return (
    <div lang="ko" className={`${pretendard.className} min-h-dvh bg-white text-neutral-900 [color-scheme:light]`}>
      {children}
    </div>
  );
}
