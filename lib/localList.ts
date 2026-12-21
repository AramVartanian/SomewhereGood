/**
 * A short list this browser keeps for its visitor (their plans, their places).
 * Reading never throws: blocked or damaged storage is an empty list.
 */

export interface LocalStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LocalList<T> {
  /** The same array until something changes, as useSyncExternalStore needs it. */
  read(): readonly T[];
  /** Replaces the list; returns false when the browser would not keep it. */
  change(next: (current: readonly T[]) => readonly T[]): boolean;
  subscribe(listener: () => void): () => void;
}

export function deviceStorage(): LocalStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const EMPTY: readonly never[] = [];

/** `trim` decides what goes when the list gets long. */
export function createLocalList<T>(key: string, parse: (item: unknown) => T | null, trim: (items: readonly T[]) => readonly T[], storage: () => LocalStore | null = deviceStorage): LocalList<T> {
  const listeners = new Set<() => void>();
  let cached: { raw: string; items: readonly T[] } | null = null;

  const readRaw = (): string => {
    try {
      return storage()?.getItem(key) ?? "";
    } catch {
      return "";
    }
  };
  const parseAll = (raw: string): readonly T[] => {
    try {
      const value: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(value) ? trim(value.flatMap((item) => parse(item) ?? [])) : EMPTY;
    } catch {
      return EMPTY;
    }
  };
  const read = (): readonly T[] => {
    const raw = readRaw();
    if (cached?.raw !== raw) cached = { raw, items: parseAll(raw) };
    return cached.items;
  };
  const notify = () => listeners.forEach((listener) => listener());

  return {
    read,
    change(next) {
      const items = next(read());
      if (items === cached?.items) return true;
      try {
        const store = storage();
        if (!store) return false;
        store.setItem(key, JSON.stringify(trim(items)));
      } catch {
        return false;
      }
      notify();
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      // Another tab changed the list.
      const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) listener();
      };
      if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
  };
}
