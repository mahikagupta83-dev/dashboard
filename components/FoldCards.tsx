"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const STORE = "folded-cards";

function load(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

/** A box's name for remembering its fold: its heading, without any words in “quotes” that change (a search). */
function nameOf(card: HTMLElement) {
  return card.querySelector(":scope > .card-head .label")?.textContent?.replace(/“[^”]*”/g, "").trim();
}

/** On the phone, each box with a title gets a fold button. Folded boxes show only their title, and
 *  which ones are folded is remembered on this device. On wider screens the buttons are hidden. */
export function FoldCards() {
  const path = usePathname();
  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const apply = () => {
      const folded = new Set(load());
      main.querySelectorAll<HTMLElement>(".card").forEach((card) => {
        const head = card.querySelector<HTMLElement>(":scope > .card-head");
        const name = nameOf(card);
        if (!head || !name) return;
        const key = `${path}|${name}`;
        const isFolded = folded.has(key);
        card.classList.toggle("folded", isFolded);
        let btn = head.querySelector<HTMLButtonElement>(":scope > .fold");
        if (!btn) {
          btn = document.createElement("button");
          btn.type = "button";
          btn.className = "fold link";
          btn.addEventListener("click", () => {
            // Read the heading again: it can change while the button stays ("Results for …" as you type).
            const key = `${path}|${nameOf(card)}`;
            const now = new Set(load());
            const closing = !now.has(key);
            if (closing) now.add(key);
            else now.delete(key);
            const save = () => {
              localStorage.setItem(STORE, JSON.stringify([...now]));
              apply();
            };
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return save();
            // Glide the box to its new height instead of snapping. Closing keeps the contents
            // showing while it shrinks, then folds them away; opening shows them, then grows.
            const from = card.offsetHeight;
            let to: number;
            if (closing) {
              card.classList.add("folded");
              to = card.offsetHeight;
              card.classList.remove("folded");
            } else {
              save();
              to = card.offsetHeight;
            }
            card.style.overflow = "hidden";
            const run = card.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 240, easing: "cubic-bezier(0.2, 0, 0, 1)" });
            run.onfinish = run.oncancel = () => {
              card.style.overflow = "";
              if (closing) save();
            };
          });
          head.appendChild(btn);
        }
        btn.setAttribute("aria-expanded", String(!isFolded));
        btn.setAttribute("aria-label", `${isFolded ? "Open" : "Fold away"} ${name}`);
      });
    };
    apply();
    // Pages re-render after saving something; put the buttons and folds back if they were dropped.
    // apply() only changes a class when it differs, so this settles straight away.
    const watch = new MutationObserver(apply);
    watch.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, [path]);
  return null;
}
