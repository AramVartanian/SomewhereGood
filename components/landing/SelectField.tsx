"use client";

import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { pickAlign, type PanelAlign } from "@/lib/landing/picker";
import { PickerPanel } from "./PickerPanel";
import { CHIP_TEXT } from "./styles";
import { useIsSheet } from "./useIsSheet";
import { usePickerEffects } from "./usePickerEffects";

interface SelectFieldProps {
  icon: LucideIcon;
  /** What the chip says: the choice, or the neutral default. */
  text: string;
  /** True when a value is set (read from the text or picked). Shown in soft red. */
  filled: boolean;
  /** Accessible name of the trigger, e.g. "City: Zurich". */
  ariaLabel: string;
  /** Title of the open panel and its accessible name, e.g. "Who is coming". */
  panelLabel: string;
  /** Which chip edge the popover prefers; it flips when that side would leave the card. */
  align?: PanelAlign;
  children: (close: () => void) => ReactNode;
}

/** One details chip: shows the current choice and opens a picker under it (a bottom sheet on phones). */
export function SelectField({ icon: FieldIcon, text, filled, ariaLabel, panelLabel, align = "left", children }: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [placed, setPlaced] = useState<PanelAlign>(align);
  const sheet = useIsSheet();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);
  const refs = useMemo(() => ({ root: rootRef, panel: panelRef, trigger: triggerRef }), []);
  usePickerEffects(open, sheet, refs, close);

  // Line the popover up with the chip's left edge, or its right edge when the left would leave the card.
  useLayoutEffect(() => {
    const chip = rootRef.current;
    const panel = panelRef.current;
    if (!open || sheet || !chip || !panel) return;
    const bounds = (chip.closest("form") ?? document.documentElement).getBoundingClientRect();
    setPlaced(pickAlign(chip.getBoundingClientRect(), panel.offsetWidth, bounds, align));
  }, [open, sheet, align]);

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
        className={`press inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border pl-3 pr-2.5 ${CHIP_TEXT} transition-colors ${tone}`}
      >
        <FieldIcon size={16} strokeWidth={1.5} className="flex-none" aria-hidden="true" />
        <span className="truncate">{text}</span>
        <ChevronDown size={16} strokeWidth={1.5} className={`flex-none transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <PickerPanel
          id={panelId}
          title={panelLabel}
          sheet={sheet}
          align={placed}
          panelRef={panelRef}
          onClose={close}
          // Measured only once the open animation has finished, so the full height counts.
          onSettled={() => panelRef.current?.scrollIntoView({ block: "nearest" })}
        >
          {children(close)}
        </PickerPanel>
      )}
    </div>
  );
}
