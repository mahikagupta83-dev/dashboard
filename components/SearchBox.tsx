"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** A search box that searches as you type (after a short pause). The button still works too. */
export function SearchBox({ id, label, placeholder, button = "Search" }: { id: string; label: string; placeholder: string; button?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [pending, start] = useTransition();
  const last = useRef(params.get("q") ?? "");

  const go = (q: string) => {
    const t = q.trim();
    if (t === last.current) return;
    last.current = t;
    start(() => router.replace(t ? `${path}?q=${encodeURIComponent(t)}` : path, { scroll: false }));
  };

  useEffect(() => {
    const t = value.trim();
    if (t.length === 1) return;
    const timer = setTimeout(() => go(t), 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <form
      className="inline"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        last.current = "\u0000";
        go(value);
      }}
    >
      <label className="sr" htmlFor={id}>{label}</label>
      <input id={id} type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} autoComplete="off" enterKeyHint="search" />
      <button type="submit" aria-busy={pending}>{pending ? "Searching…" : button}</button>
    </form>
  );
}
