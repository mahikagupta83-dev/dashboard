"use client";

import { useEffect, useRef, useState } from "react";

import { addFoodManual, addInboxNote, logWeight, quickAddTask } from "@/app/(app)/actions";
import { todayISO } from "@/lib/dates";

/** The round "+" button on every page: jot a note into Tangled thoughts without leaving the page. */
const ADD = [
  { href: "/food", label: "Food" },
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

type Mode = "thought" | "todo" | "weight" | "kcal";
const COPY: Record<Mode, { title: string; saved: string }> = {
  thought: { title: "Tangled thoughts", saved: "Saved to Tangled thoughts" },
  todo: { title: "New to-do", saved: "Added to your to-dos" },
  weight: { title: "Weight", saved: "Weight saved" },
  kcal: { title: "Calories", saved: "Calories added" },
};

export function JotButton() {
  const [mode, setMode] = useState<Mode>("thought");
  const [open, setOpen] = useState(false);
  const show = (m: Mode) => { setMode(m); setMenu(false); setOpen(true); };
  const box2 = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [saved, setSaved] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) (mode === "thought" ? box.current : box2.current)?.focus();
  }, [open, mode]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  return (
    <div className="jot">
      {saved && <div className="saved" role="status">{COPY[mode].saved}</div>}
      {open && (
        <form
          action={async (f) => {
            if (mode === "thought") await addInboxNote(f);
            else if (mode === "todo") await quickAddTask(f);
            else if (mode === "kcal") await addFoodManual(f);
            else await logWeight(f);
            setOpen(false);
            setSaved(true);
          }}
        >
          <label className="label" htmlFor="jot-body">{COPY[mode].title}</label>
          {mode === "thought" && <textarea ref={box} id="jot-body" name="body" placeholder="A thought, something to research… (start with Research: or Idea: to file it)" required />}
          {mode === "todo" && <input ref={box2} id="jot-body" name="title" placeholder="What needs doing?" required />}
          {mode === "weight" && <input ref={box2} id="jot-body" name="kg" inputMode="decimal" placeholder="kg, e.g. 63" required />}
          {mode === "weight" && <label className="field">Day<input name="day" type="date" defaultValue={todayISO()} max={todayISO()} required /></label>}
          {mode === "kcal" && <input ref={box2} id="jot-body" name="kcal" type="number" inputMode="numeric" min="1" max="5000" placeholder="kcal, e.g. 350" required />}
          {mode === "kcal" && <input name="name" aria-label="What it was (optional)" placeholder="What it was (optional)" />}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="ghost small" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="small">Save</button>
          </div>
        </form>
      )}
      {menu && !open && <div className="add-dim" aria-hidden="true" onClick={() => setMenu(false)} />}
      {menu && !open && (
        <nav className="add-menu" aria-label="Add">
          <button type="button" className="ghost" onClick={() => show("todo")}>To-do</button>
          <button type="button" className="ghost" onClick={() => show("kcal")}>Calories</button>
          <button type="button" className="ghost" onClick={() => show("weight")}>Weight</button>
          <a className="btn ghost" href="/fitness/choose" onClick={() => setMenu(false)}>Gym session</a>
          <button type="button" className="ghost" onClick={() => show("thought")}>Tangled thoughts</button>
          {ADD.map((a) => <a key={a.href + a.label} className="btn ghost" href={a.href} onClick={() => setMenu(false)}>{a.label}</a>)}
        </nav>
      )}
      {/* Desktop: the thought bubble opens the note box. Phone: + opens a menu of everything you can add. */}
      <button type="button" className="jot-bubble" aria-expanded={open} aria-label={open ? "Close Tangled thoughts" : "Add to Tangled thoughts"} onClick={() => { setMode("thought"); setOpen((o) => !o); }}>
        {open ? "×" : <Bubble />}
      </button>
      <button type="button" className="jot-plus" aria-expanded={open || menu} aria-label={open || menu ? "Close" : "Add something"}
        onClick={() => { if (open) setOpen(false); else setMenu((m) => !m); }}>
        {open || menu ? "×" : "+"}
      </button>
    </div>
  );
}
