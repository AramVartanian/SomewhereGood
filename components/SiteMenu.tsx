"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CircleHelp, Mail, Menu, X, type LucideIcon } from "lucide-react";
import { MENU_ITEMS, type MenuIcon, type MenuItem } from "@/lib/siteMenu";

const ICONS: Record<MenuIcon, LucideIcon> = { mail: Mail, help: CircleHelp };

const ITEM = "flex items-center gap-2.5 rounded-control px-3 py-2.5 text-[15px] text-ink transition hover:bg-red-soft hover:text-red focus-visible:bg-red-soft";

function MenuLink({ item, onPick }: { item: MenuItem; onPick: () => void }) {
  const Icon = item.icon ? ICONS[item.icon] : null;
  const content = (
    <>
      {Icon && <Icon size={18} strokeWidth={1.5} aria-hidden="true" className="flex-none text-red" />}
      {item.label}
    </>
  );
  if (/^https?:/.test(item.href)) {
    return (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={ITEM} onClick={onPick}>
        {content}
      </a>
    );
  }
  return (
    <Link href={item.href} className={ITEM} onClick={onPick}>
      {content}
    </Link>
  );
}

/**
 * The top-right menu: the About page sections, including the newsletter sign-up and help.
 * Closes on Escape (focus returns to the button), on a click outside and when the page changes.
 */
export function SiteMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => setIsOpen(false), [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [isOpen]);

  const Icon = isOpen ? X : Menu;
  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Menu"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className="grid size-10 place-items-center rounded-full text-red transition hover:bg-red-soft"
      >
        <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <nav
        id={panelId}
        aria-label="Site"
        hidden={!isOpen}
        className="absolute right-0 top-12 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-card border border-line bg-paper p-2 text-left shadow-pop"
      >
        <ul>
          {MENU_ITEMS.map((item, index) => (
            <li key={item.label} className={item.icon && !MENU_ITEMS[index - 1]?.icon ? "mt-1 border-t border-line pt-1" : ""}>
              <MenuLink item={item} onPick={() => setIsOpen(false)} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
