"use client";

import { useEffect, type RefObject } from "react";

const SELECTED = "[aria-pressed='true']";
const FOCUSABLE = "button:not([disabled])";

interface PickerRefs {
  root: RefObject<HTMLElement | null>;
  panel: RefObject<HTMLElement | null>;
  trigger: RefObject<HTMLElement | null>;
}

/**
 * While a picker is open: focus its chosen option, close on Escape and on a press outside.
 * As a sheet it also holds Tab inside and locks the page behind it.
 */
export function usePickerEffects(open: boolean, sheet: boolean, refs: PickerRefs, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const panel = refs.panel.current;
    const first = panel?.querySelector<HTMLElement>(SELECTED) ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });
    // Without an animation there is no animationend to wait for.
    if (!sheet && window.matchMedia("(prefers-reduced-motion: reduce)").matches) panel?.scrollIntoView({ block: "nearest" });

    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!refs.root.current?.contains(target) && !refs.panel.current?.contains(target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && sheet) trapTab(e, refs.panel.current);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    if (sheet) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, sheet, refs, close]);
}

/** Keeps Tab and Shift+Tab cycling inside the sheet. */
function trapTab(e: KeyboardEvent, panel: HTMLElement | null) {
  const items = Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !panel?.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !panel?.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}
