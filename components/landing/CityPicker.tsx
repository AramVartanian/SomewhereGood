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
        className="press flex min-h-11 items-center gap-1.5 rounded-control border border-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors hover:border-red"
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
          className="animate-popover absolute left-0 top-full z-50 mt-2 max-h-72 w-56 origin-top-left overflow-y-auto rounded-card border border-line bg-paper p-1.5 shadow-[var(--shadow-pop)]"
        >
          {GROUPS.map((group) => (
            <div key={group} role="group" aria-label={group}>
              <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-muted">{group}</p>
              {CITIES.filter((c) => c.group === group).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={c.id === value}
                  onClick={() => pick(c.id)}
                  className="flex min-h-11 w-full items-center justify-between rounded-control px-2.5 text-left text-sm font-medium text-ink hover:bg-red-soft aria-selected:text-red"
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
