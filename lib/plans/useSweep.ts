"use client";

import { useEffect } from "react";
import { usePlans } from "@/lib/useLibrary";
import { planLibrary, UNDO_MS } from "./library";

const RETRY_MS = 60_000;

/**
 * Deletes on the server what the visitor deleted, on whatever page they are by
 * then: once Undo has passed, at once when they leave the site, and again
 * later when the server could not be reached.
 */
export function useSweep(): void {
  const hasDeleted = usePlans().some((e) => e.deletedAt !== null);
  useEffect(() => {
    if (!hasDeleted) return;
    const sweep = () => void planLibrary.sweep();
    const sweepAll = () => void planLibrary.sweep(Date.now(), 0);
    sweep();
    const timer = setTimeout(sweep, UNDO_MS + 200);
    const retry = setInterval(sweep, RETRY_MS);
    window.addEventListener("pagehide", sweepAll);
    window.addEventListener("online", sweep);
    return () => {
      clearTimeout(timer);
      clearInterval(retry);
      window.removeEventListener("pagehide", sweepAll);
      window.removeEventListener("online", sweep);
    };
  }, [hasDeleted]);
}
