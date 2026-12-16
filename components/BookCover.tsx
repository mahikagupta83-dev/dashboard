"use client";

import { useState } from "react";

/** A book's cover: the saved photo, an Open Library cover (through our own server), or, if neither
 *  loads, a plain printed-style cover with the title. */
export function BookCover({ src, title, width = 70 }: { src: string | null; title: string; width?: number }) {
  const [failed, setFailed] = useState(false);
  const url = !src ? null : src.startsWith("https://covers.openlibrary.org/") ? `/api/cover?u=${encodeURIComponent(src)}` : src;
  if (!url || failed) {
    return (
      <div className="book-fallback" style={{ width, height: Math.round(width * 1.5) }} aria-hidden="true">
        <span>{title}</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" onError={() => setFailed(true)} style={{ width, height: Math.round(width * 1.5), objectFit: "cover", borderRadius: 6 }} />;
}
