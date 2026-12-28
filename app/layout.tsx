import type { Metadata } from "next";
import "@/assets/fonts/wanted-sans-1.0.3/WantedSansVariable.css";
import { Measure } from "@/components/measure";
import { PhotoTrouble } from "@/components/private-photo";
import { ToastLayer } from "@/components/ui/toast";
import { siteUrl } from "@/lib/deploy";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "모아 | 우리의 순간들을 하나로 모아", template: "%s | 모아" },
  description: "사진을 모으고, 함께 꾸미는 우리만의 포토북",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}<PhotoTrouble /><ToastLayer />{process.env.MEASURE === "on" && <Measure />}</body>
    </html>
  );
}
