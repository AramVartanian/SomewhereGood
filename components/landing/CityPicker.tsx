"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MapPin } from "lucide-react";
import { locationName } from "@/lib/plan/cities";
import { CityChooser } from "./CityChooser";

interface CityPickerProps {
  /** A suggested city's id or the name of any other city. */
  value: string;
  onChange: (location: string) => void;
  /** "chip": a round white-on-glass button, for the bar on the start page photo. */
  variant?: "field" | "chip";
}

const STYLES = {
  field: {
    button: "h-12 w-full justify-center gap-2 rounded-control border border-line bg-paper px-5 text-base text-ink hover:border-red aria-expanded:border-red sm:w-auto",
    pin: "text-red",
    chevron: "text-muted",
    name: "max-w-48",
  },
  chip: {
    button: "h-12 flex-none gap-1.5 rounded-full px-2.5 text-base text-white hover:bg-white/15 aria-expanded:bg-white/15 sm:px-4",
    pin: "text-white",
    chevron: "text-white/80 max-sm:hidden",
    name: "max-w-24 sm:max-w-40",
  },
} as const;

/** The chosen city as a button that opens the chooser. The chooser spans the nearest positioned parent. */
export function CityPicker({ value, onChange, variant = "field" }: CityPickerProps) {
  const style = STYLES[variant];
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (e: Event) => {
      const target = e.target as Node;
      // The chooser lives in a portal, outside this element, so it is checked on its own.
      if (!rootRef.current?.contains(target) && !document.getElementById(panelId)?.contains(target)) setIsOpen(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen, panelId]);

  const choose = (location: string) => {
    onChange(location);
    setIsOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="flex-none">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={`City: ${locationName(value)}`}
        onClick={() => setIsOpen((open) => !open)}
        className={`press flex items-center font-semibold transition-colors ${style.button}`}
      >
        <MapPin size={18} strokeWidth={1.5} className={`shrink-0 ${style.pin}`} aria-hidden="true" />
        <span className={`truncate ${style.name}`}>{locationName(value)}</span>
        <ChevronDown size={16} strokeWidth={1.5} className={`shrink-0 ${style.chevron} transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {/* In a portal: a parent with a blur filter would otherwise trap the fixed dialog inside itself. */}
      {isOpen &&
        createPortal(
          <>
            {/* Dims the page behind; a tap on it closes the chooser. */}
            <div aria-hidden="true" onClick={() => setIsOpen(false)} className="animate-fade fixed inset-0 z-50 bg-night/50" />
            <CityChooser id={panelId} value={value} onChoose={choose} />
          </>,
          document.body,
        )}
    </div>
  );
}
