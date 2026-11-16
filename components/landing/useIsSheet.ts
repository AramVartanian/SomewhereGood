"use client";

import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 639px)";

const subscribe = (notify: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** True on phones, where pickers open as a bottom sheet instead of a popover. */
export function useIsSheet(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
