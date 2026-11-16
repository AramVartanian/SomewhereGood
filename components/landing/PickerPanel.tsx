"use client";

import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { LABEL } from "./styles";
import type { PanelAlign } from "@/lib/landing/picker";

interface PickerPanelProps {
  id: string;
  title: string;
  sheet: boolean;
  align: PanelAlign;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  /** Called once the open animation has finished, so the full height can be scrolled into view. */
  onSettled: () => void;
  children: ReactNode;
}

const SHELL = "z-50 flex flex-col border border-line bg-paper shadow-[var(--shadow-pop)]";
const SHEET = "animate-sheet fixed inset-x-0 bottom-0 max-h-[85dvh] rounded-t-[28px] border-b-0 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-7";
const POPOVER = "animate-popover absolute top-full mt-2 w-[28rem] scroll-mb-6 max-w-[calc(100vw-2rem)] rounded-3xl p-3.5";

/** The open picker: a popover under its chip on wide screens, a bottom sheet on phones. */
export function PickerPanel({ id, title, sheet, align, panelRef, onClose, onSettled, children }: PickerPanelProps) {
  const edge = align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left";
  const panel = (
    <div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-modal={sheet || undefined}
      aria-label={title}
      onAnimationEnd={sheet ? undefined : onSettled}
      className={`${SHELL} ${sheet ? SHEET : `${POPOVER} ${edge}`}`}
    >
      {sheet && (
        <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-x-0 top-0 grid h-11 place-items-start justify-center pt-2.5">
          <span className="h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        </button>
      )}
      <p className={LABEL}>{title}</p>
      <div className="-mb-1 -mx-1 mt-2 min-h-0 flex-1 overflow-y-auto p-1">{children}</div>
      {sheet && (
        <button type="button" onClick={onClose} className="press mt-3 min-h-11 flex-none rounded-full bg-red text-sm font-semibold text-paper transition-colors hover:bg-red-dark">
          Done
        </button>
      )}
    </div>
  );
  if (!sheet) return panel;
  return createPortal(
    <>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="animate-scrim fixed inset-0 z-50 bg-ink/40" />
      {panel}
    </>,
    document.body,
  );
}
