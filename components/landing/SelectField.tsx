"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";

interface SelectFieldProps {
  icon: LucideIcon;
  /** What the chip says: the choice, or the neutral default. */
  text: string;
  /** True when a value is set (read from the text or picked). Shown in soft red. */
  filled: boolean;
  /** Accessible name of the trigger, e.g. "City: Zurich". */
  ariaLabel: string;
  /** Accessible name of the popover. */
  panelLabel: string;
  /** Which edge the popover lines up with on wide screens. On phones it spans the row. */
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}

const SELECTED = "[aria-pressed='true']";
const ANY_BUTTON = "button:not([disabled])";

/** One details chip: shows the current choice and opens a popover picker. */
export function SelectField({ icon: FieldIcon, text, filled, ariaLabel, panelLabel, align = "left", children }: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(SELECTED) ?? panel?.querySelector<HTMLElement>(ANY_BUTTON);
    first?.focus({ preventScroll: true });
    // Without an animation there is no animationend to wait for.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) panel?.scrollIntoView({ block: "nearest" });
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const tone = filled ? "border-red/25 bg-red-soft text-red" : "border-line bg-paper text-muted hover:border-red/40 hover:text-ink";

  return (
    <div ref={rootRef} className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={`press inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors ${tone}`}
      >
        <FieldIcon size={16} strokeWidth={1.5} className="flex-none" aria-hidden="true" />
        <span className="truncate">{text}</span>
        <ChevronDown size={16} strokeWidth={1.5} className={`hidden flex-none transition-transform duration-200 sm:block ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={panelLabel}
          // Measured only once the open animation has finished, so the full height counts.
          onAnimationEnd={() => panelRef.current?.scrollIntoView({ block: "nearest" })}
          className={`animate-popover absolute inset-x-0 top-full z-50 mt-2 scroll-mb-4 rounded-3xl border border-line bg-paper p-2 shadow-[var(--shadow-pop)] sm:w-80 ${
            align === "right" ? "sm:left-auto sm:right-0 sm:origin-top-right" : "sm:right-auto sm:left-0 sm:origin-top-left"
          }`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
