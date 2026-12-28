"use client";

import { useEffect } from "react";
import { toast } from "./toast";

/** Says once what was just finished on the page before, and takes the reason out of the address. */
export function ArrivalToast({ param, text }: { param: string; text: string }) {
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (!query.has(param)) return;
    query.delete(param);
    window.history.replaceState(null, "", `${window.location.pathname}${query.size ? `?${query}` : ""}`);
    toast(text);
  }, [param, text]);
  return null;
}
