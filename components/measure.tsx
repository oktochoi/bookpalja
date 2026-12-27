"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { measuredUrl } from "@/lib/measure";

function tidy<T extends { url: string }>(event: T): T | null {
  const url = measuredUrl(event.url);
  return url === null ? null : { ...event, url };
}

/** Visits and loading times, counted by Vercel without cookies. */
export const Measure = () => <><Analytics beforeSend={tidy} /><SpeedInsights beforeSend={tidy} /></>;
