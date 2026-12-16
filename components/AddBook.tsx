"use client";

import { useRef, useState, useTransition } from "react";

import { addBook } from "@/app/(app)/actions";

/** The Reading / Want to read buttons on a search result. Shows "Added" once saved and can't add twice. */
export function AddBook({ title, author, cover, pages }: { title: string; author: string; cover?: string; pages?: number }) {
  const busy = useRef(false);
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<string | null>(null);
  const add = (status: "reading" | "want") => {
    if (busy.current || added) return;
    busy.current = true;
    const f = new FormData();
    f.set("title", title);
    f.set("author", author);
    f.set("cover", cover ?? "");
    f.set("pages", pages ? String(pages) : "");
    f.set("status", status);
    start(async () => {
      try {
        const r = await addBook(f);
        setAdded(r === "exists" ? "Already on your shelf" : status === "reading" ? "Added to Reading now" : "Added to Want to read");
      } finally {
        busy.current = false;
      }
    });
  };
  if (added) return <p className="small book-added" role="status">{added}</p>;
  return (
    <div className="row">
      <button className="small" type="button" disabled={pending} onClick={() => add("reading")}>Reading</button>
      <button className="ghost small" type="button" disabled={pending} onClick={() => add("want")}>Want to read</button>
    </div>
  );
}
