"use client";

import { useRef, useState, useTransition } from "react";

import { quickAddTask } from "@/app/(app)/actions";

/** Adds one Google Task. The box clears straight away and extra Enter presses while it saves are ignored,
 *  so a to-do can't be added twice. */
export function AddTaskForm({ id, placeholder, withDue = false, small = false }: { id: string; placeholder: string; withDue?: boolean; small?: boolean }) {
  const busy = useRef(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState("");
  return (
    <form
      className="inline"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        if (busy.current || !String(data.get("title") ?? "").trim()) return;
        busy.current = true;
        form.reset();
        start(async () => {
          try {
            setFailed("");
            await quickAddTask(data);
          } catch {
            setFailed(String(data.get("title")));
          } finally {
            busy.current = false;
          }
        });
      }}
    >
      <label className="sr" htmlFor={id}>New to-do</label>
      <input id={id} name="title" placeholder={placeholder} autoComplete="off" />
      {withDue && (
        <>
          <label className="sr" htmlFor={`${id}-due`}>Due date</label>
          <input id={`${id}-due`} name="due" type="date" style={{ maxWidth: 170 }} />
        </>
      )}
      <button type="submit" className={small ? "small" : undefined} aria-busy={pending}>{pending ? "Adding…" : "Add"}</button>
      {failed && <p className="small error" role="alert" style={{ flexBasis: "100%", margin: 0 }}>Couldn’t add “{failed}”. Check your connection and try again.</p>}
    </form>
  );
}
