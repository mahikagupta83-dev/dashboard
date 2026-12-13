"use client";

import { usePathname } from "next/navigation";

import { BOTTOM, NAV } from "@/lib/nav";

export function SideNav() {
  const path = usePathname();
  return (
    <>
      {NAV.map((n) => (
        <a key={n.href} className="nav" href={n.href} aria-current={isHere(path, n.href) ? "page" : undefined}>
          {n.label}
        </a>
      ))}
    </>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="bottom" aria-label="Main">
      {BOTTOM.map((n) => (
        <a key={n.href} href={n.href} aria-current={isHere(path, n.href) ? "page" : undefined}>
          {n.label}
        </a>
      ))}
    </nav>
  );
}

function isHere(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}
