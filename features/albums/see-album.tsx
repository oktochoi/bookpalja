"use client";

import { useEffect } from "react";
import { seeAlbum } from "./actions";

/** Takes the mark off the shelf once the album is really looked at. `latest`: what is on the screen; again when it changes. */
export function SeeAlbum({ albumId, latest }: { albumId: string; latest: string }) {
  useEffect(() => {
    const look = () => { if (!document.hidden) void seeAlbum(albumId).catch(() => {}); };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [albumId, latest]);
  return null;
}
