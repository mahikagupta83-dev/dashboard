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
        const name = head?.querySelector(".label")?.textContent?.trim();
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
            const now = new Set(load());
            if (now.has(key)) now.delete(key);
            else now.add(key);
            localStorage.setItem(STORE, JSON.stringify([...now]));
            apply();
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
