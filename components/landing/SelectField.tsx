"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";

interface SelectFieldProps {
  label: string;
  icon: LucideIcon;
  /** Shown when something is picked; the placeholder shows otherwise. */
  value: string | null;
  placeholder: string;
  /** Accessible name of the trigger, e.g. "City: Zurich". */
  ariaLabel: string;
  /** Accessible name of the popover. */
  panelLabel: string;
  /** Which edge the popover lines up with, so it stays on screen in a two-column grid. */
  align?: "left" | "right";
  className?: string;
  children: (close: () => void) => ReactNode;
}

/** One field of the search card: a label, the current choice, and a popover to change it. */
export function SelectField({ label, icon: FieldIcon, value, placeholder, ariaLabel, panelLabel, align = "left", className = "", children }: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={`press flex w-full items-center gap-3 rounded-control px-3.5 py-3 text-left transition-colors hover:bg-cream ${open ? "bg-cream" : ""}`}
      >
        <FieldIcon size={18} strokeWidth={1.5} className="flex-none text-red" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-muted">{label}</span>
          <span className={`block truncate text-sm font-medium ${value ? "text-ink" : "text-muted"}`}>{value ?? placeholder}</span>
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className={`hidden flex-none text-muted transition-transform duration-200 sm:block ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={panelLabel}
          className={`animate-popover absolute top-full z-50 mt-2 w-[min(320px,calc(100vw-40px))] rounded-card border border-line bg-paper p-2 shadow-[var(--shadow-pop)] ${
            align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
          }`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
