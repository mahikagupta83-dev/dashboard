"use client";

import { useEffect, useRef, useState } from "react";

import { addInboxNote } from "@/app/(app)/actions";

/** The round "+" button on every page: jot a note into Tangled thoughts without leaving the page. */
export function JotButton() {
  const [open, setOpen] = useState(false);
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
      <button type="button" aria-expanded={open} aria-label={open ? "Close note" : "Jot something down"} onClick={() => setOpen((o) => !o)}>
        {open ? "×" : "+"}
      </button>
    </div>
  );
}
