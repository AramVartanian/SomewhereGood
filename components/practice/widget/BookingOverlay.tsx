"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { FOCUS } from "./theme";

interface BookingOverlayProps {
  /** Address of the booking flow shown inside the frame. */
  src: string;
  onClose: () => void;
}

/** A dialog over the homepage that holds the booking flow in an iframe. Escape or the close button dismiss it. */
export function BookingOverlay({ src, onClose }: BookingOverlayProps) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="widget-overlay-title" className="flex h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white sm:h-[min(760px,90dvh)] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3">
          <p id="widget-overlay-title" className="text-base font-semibold text-zinc-900">
            Book a table
          </p>
          <button ref={closeButton} type="button" aria-label="Close booking" onClick={onClose} className={`inline-flex size-11 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 ${FOCUS}`}>
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <iframe src={src} title="Table booking" className="w-full flex-1 border-0" />
      </div>
    </div>
  );
}
