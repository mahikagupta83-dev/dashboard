"use client";

import { useEffect } from "react";

const MARKED = "just-marked-done";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Small touches when you tick things off. Nothing here changes what gets saved:
 *  - ticking a habit fills its box with a little bounce;
 *  - finishing a to-do crosses it out, then it slides up and away before the list refreshes;
 *  - "Mark as done" on Fitness settles in with a tick once the page comes back.
 *  With Reduce Motion on, everything saves straight away with no movement. */
export function Motion() {
  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;

      if (form.classList.contains("mark-done")) {
        sessionStorage.setItem(MARKED, String(Date.now()));
        return;
      }
      if (!form.classList.contains("check")) return;
      const btn = form.querySelector<HTMLButtonElement>(".hbtn");
      if (!btn || btn.classList.contains("on")) return; // un-ticking: no fuss

      // A habit: fill the box now; the page refresh then shows the saved tick.
      if (form.querySelector('input[name="day"]')) {
        if (calm()) return;
        btn.classList.add("ticking");
        btn.addEventListener("animationend", () => btn.classList.remove("ticking"), { once: true });
        return;
      }

      // A to-do being marked done: let the cross-out play, then send it.
      const marking = form.querySelector<HTMLInputElement>('input[name="done"]')?.value === "1";
      if (!marking || calm() || form.dataset.going) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      form.dataset.going = "1";
      // On the full list with done items showing, the to-do stays (crossed out), so it doesn't slide away.
      const stays = location.pathname === "/tasks" && new URLSearchParams(location.search).get("done") === "1";
      form.classList.add("finishing");
      if (!stays) setTimeout(() => form.classList.add("leaving"), 220);
      setTimeout(() => form.requestSubmit(), stays ? 260 : 460);
      // If saving fails and the to-do is still here, bring it back.
      setTimeout(() => {
        if (!form.isConnected) return;
        form.classList.remove("finishing", "leaving");
        delete form.dataset.going;
      }, 8000);
    };
    document.addEventListener("submit", onSubmit, true);

    // Mark as done: when the page comes back showing "Marked as done", let it settle in once.
    const settle = () => {
      const at = Number(sessionStorage.getItem(MARKED) || 0);
      if (!at) return;
      const el = document.querySelector<HTMLElement>(".marked");
      if (!el) {
        if (Date.now() - at > 15000) sessionStorage.removeItem(MARKED);
        return;
      }
      sessionStorage.removeItem(MARKED);
      if (!calm()) el.classList.add("marked-now");
    };
    settle();
    const main = document.querySelector("main");
    const watch = new MutationObserver(settle);
    if (main) watch.observe(main, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("submit", onSubmit, true);
      watch.disconnect();
    };
  }, []);
  return null;
}
