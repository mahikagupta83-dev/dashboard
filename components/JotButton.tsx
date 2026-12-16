"use client";

import { useEffect, useRef, useState } from "react";

import { addInboxNote } from "@/app/(app)/actions";

/** The round "+" button on every page: jot a note into Tangled thoughts without leaving the page. */
const ADD = [
  { href: "/tasks", label: "To-do or reminder" },
  { href: "/food", label: "Food" },
  { href: "/fitness#weight", label: "Weight" },
  { href: "/fitness", label: "Gym session" },
  { href: "/calendar", label: "Calendar event" },
  { href: "/books", label: "Book" },
  { href: "/substack-ideas", label: "Substack idea" },
];

/** A thought bubble, drawn (no emoji). */
function Bubble() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M9 18.5c-3.3 0-6-2.3-6-5.3 0-2.6 2-4.7 4.7-5.2C8.5 5.5 10.9 4 13.6 4c2.5 0 4.7 1.3 5.6 3.3 3 .2 5.3 2.5 5.3 5.4 0 3.2-2.7 5.8-6 5.8H9Z" />
      <circle cx="8" cy="22" r="1.7" />
      <circle cx="4.6" cy="25" r="1" />
    </svg>
  );
}

export function JotButton() {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [saved, setSaved] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  return (
    <div className="jot">
      {saved && <div className="saved" role="status">Saved to Tangled thoughts</div>}
      {open && (
        <form
          action={async (f) => {
            await addInboxNote(f);
            setOpen(false);
            setSaved(true);
          }}
        >
          <label className="label" htmlFor="jot-body">Jot it down</label>
          <textarea ref={box} id="jot-body" name="body" placeholder="A thought, a to-do, something to research… (start with Research: or Idea: to file it)" required />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="ghost small" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="small">Save</button>
          </div>
        </form>
      )}
      {menu && !open && <div className="add-dim" aria-hidden="true" onClick={() => setMenu(false)} />}
      {menu && !open && (
        <nav className="add-menu" aria-label="Add">
          <button type="button" className="ghost" onClick={() => { setMenu(false); setOpen(true); }}>A thought</button>
          {ADD.map((a) => <a key={a.href + a.label} className="btn ghost" href={a.href} onClick={() => setMenu(false)}>{a.label}</a>)}
        </nav>
      )}
      {/* Desktop: the thought bubble opens the note box. Phone: + opens a menu of everything you can add. */}
      <button type="button" className="jot-bubble" aria-expanded={open} aria-label={open ? "Close note" : "Jot down a thought"} onClick={() => setOpen((o) => !o)}>
        {open ? "×" : <Bubble />}
      </button>
      <button type="button" className="jot-plus" aria-expanded={open || menu} aria-label={open || menu ? "Close" : "Add something"}
        onClick={() => { if (open) setOpen(false); else setMenu((m) => !m); }}>
        {open || menu ? "×" : "+"}
      </button>
    </div>
  );
}
