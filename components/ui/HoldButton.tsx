"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** How long the button has to be held. Long enough not to fire by accident, short enough not to annoy. */
export const HOLD_MS = 700;
const HINT_MS = 1_600;

interface HoldButtonProps {
  /** Accessible name, e.g. "Delete Saturday in Zurich". "(hold)" is said after it. */
  label: string;
  onConfirm: () => void;
  className: string;
  /** Shown in place of the children for a moment after a tap that was too short. */
  hint?: string;
  title?: string;
  children: ReactNode;
}

/**
 * A button for things that cannot be taken back with one tap: it fires only after being held.
 * A fill runs across while it is held; a short tap shows the hint instead. Space and Enter work the same way.
 */
export function HoldButton({ label, onConfirm, className, hint = "Hold to delete", title, children }: HoldButtonProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [isHinting, setIsHinting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      clear();
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  const start = useCallback(() => {
    if (timer.current) return;
    setIsHolding(true);
    setIsHinting(false);
    timer.current = setTimeout(() => {
      timer.current = null;
      setIsHolding(false);
      onConfirm();
    }, HOLD_MS);
  }, [onConfirm]);

  const cancel = useCallback(() => {
    if (!timer.current) return;
    clear();
    setIsHolding(false);
    setIsHinting(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setIsHinting(false), HINT_MS);
  }, []);

  const isHoldKey = (key: string) => key === " " || key === "Enter";

  return (
    <button
      type="button"
      aria-label={`${label} (hold)`}
      title={title ?? hint}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if (!isHoldKey(e.key)) return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (isHoldKey(e.key)) cancel();
      }}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative select-none overflow-hidden [-webkit-touch-callout:none] ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left bg-red/15"
        style={{ transform: `scaleX(${isHolding ? 1 : 0})`, transition: isHolding ? `transform ${HOLD_MS}ms linear` : "transform 150ms ease-out" }}
      />
      <span className="relative inline-flex items-center gap-1.5" aria-live="polite">
        {isHinting ? <span className="whitespace-nowrap">{hint}</span> : children}
      </span>
    </button>
  );
}
