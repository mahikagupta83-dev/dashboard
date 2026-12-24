"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { swapByPhoto } from "@/app/(app)/actions";

/** "Swap by photo": take a picture of the machine; Claude names it and it goes into today's session. */
export function MachinePhoto({ session, list, current }: { session: number; list: string; current: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="stack" style={{ gap: 6 }}>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr"
        aria-label="Photo of the machine"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setMsg("Looking at the photo…");
          const img = new Image();
          img.onload = () => {
            const w = Math.min(768, img.width);
            const h = Math.round((img.height / img.width) * w);
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            c.getContext("2d")!.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(img.src);
            const data = new FormData();
            data.set("session", String(session));
            data.set("list", list);
            data.set("current", current);
            data.set("photo", c.toDataURL("image/jpeg", 0.8));
            start(async () => {
              const r = await swapByPhoto(data);
              setMsg(r.message);
              if (r.ok) router.push(`/fitness/session/${session}${r.at !== undefined && r.at >= 0 ? `#ex-${r.at}` : ""}`);
            });
          };
          img.onerror = () => setMsg("That photo couldn't be read. Try again.");
          img.src = URL.createObjectURL(file);
        }}
      />
      <button type="button" className="ghost big-btn" onClick={() => input.current?.click()} aria-busy={pending} disabled={pending}>
        {pending ? "Looking…" : "Swap by photo of the machine"}
      </button>
      {msg && <p className="small muted" role="status">{msg}</p>}
    </div>
  );
}
