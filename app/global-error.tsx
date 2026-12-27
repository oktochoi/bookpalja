"use client";

import "@/assets/fonts/wanted-sans-1.0.3/WantedSansVariable.css";
import { ErrorNotice } from "@/components/error-notice";
import "./globals.css";

/** Takes the place of the layout, so it brings its own document. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return <html lang="ko"><body className="antialiased"><title>문제가 생겼어요 | 모아</title><ErrorNotice {...props} /></body></html>;
}
