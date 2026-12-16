"use client";

import { useRef, useState, useTransition } from "react";

import { setBookCover } from "@/app/(app)/actions";

/** "Use my photo": pick a photo (or take one), shrink it on the phone, and save it as the cover. */
export function BookPhoto({ id, title }: { id: number; title: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr"
        aria-label={`Photo for the cover of ${title}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const img = new Image();
          img.onload = () => {
            const w = 320;
            const h = Math.round((img.height / img.width) * w);
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            c.getContext("2d")!.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(img.src);
            const data = new FormData();
            data.set("id", String(id));
            data.set("cover", c.toDataURL("image/jpeg", 0.8));
            start(async () => {
              await setBookCover(data);
              setMsg("Cover saved");
            });
          };
          img.onerror = () => setMsg("That photo couldn’t be read");
          img.src = URL.createObjectURL(file);
        }}
      />
      <button type="button" className="ghost small" onClick={() => input.current?.click()} aria-busy={pending}>{pending ? "Saving…" : "Use my photo"}</button>
      {msg && <span className="small muted" role="status">{msg}</span>}
    </>
  );
}
