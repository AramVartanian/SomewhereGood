"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, MapPin } from "lucide-react";
import { CITIES, cityById, type City, type CityId } from "@/lib/plan/cities";

interface CityPickerProps {
  value: CityId;
  onChange: (id: CityId) => void;
}

const GROUPS: City["group"][] = ["Switzerland", "City trips"];

/** City dropdown: a fixed list instead of free text. */
export function CityPicker({ value, onChange }: CityPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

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

  const pick = (id: CityId) => {
    onChange(id);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`City: ${cityById(value).name}`}
        onClick={() => setOpen((o) => !o)}
        className="press flex items-center gap-1.5 rounded-full border border-line bg-cream/60 px-3 py-1.5 text-sm font-medium text-ink hover:border-gold"
      >
        <MapPin size={16} strokeWidth={1.5} className="text-red" aria-hidden="true" />
        {cityById(value).name}
        <ChevronDown size={14} strokeWidth={1.5} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Choose a city"
          className="animate-popover absolute left-0 top-full z-50 mt-2 max-h-72 w-56 overflow-y-auto rounded-2xl border border-line bg-paper p-1.5 shadow-[0_18px_40px_-12px_rgba(42,28,28,0.28)]"
        >
          {GROUPS.map((group) => (
            <div key={group} role="group" aria-label={group}>
              <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{group}</p>
              {CITIES.filter((c) => c.group === group).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={c.id === value}
                  onClick={() => pick(c.id)}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-red-soft aria-selected:font-semibold aria-selected:text-red"
                >
                  {c.name}
                  {c.id === value && <Check size={15} strokeWidth={1.5} aria-hidden="true" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
