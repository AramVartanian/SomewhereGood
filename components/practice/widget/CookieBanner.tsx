import { Cookie } from "lucide-react";
import { FOCUS } from "./theme";

const BUTTON = `min-h-11 flex-1 rounded-full px-5 text-sm font-semibold sm:flex-none ${FOCUS}`;

interface CookieBannerProps {
  onChoice: (accepted: boolean) => void;
}

/**
 * Covers the bottom of the screen until answered. On a phone it is tall enough
 * to lie over part of the "Book a table" button, as such banners often do.
 */
export function CookieBanner({ onChoice }: CookieBannerProps) {
  return (
    <div role="region" aria-label="Cookie notice" className="fixed inset-x-0 bottom-0 z-40 flex h-36 flex-col justify-between gap-2 border-t border-zinc-300 bg-white p-4 text-zinc-900 shadow-[0_-8px_24px_rgba(0,0,0,0.18)] sm:h-auto sm:flex-row sm:items-center sm:px-8">
      <p className="flex items-start gap-2 text-sm">
        <Cookie size={18} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>We use cookies to remember your table preferences. You can decline and still book.</span>
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => onChoice(false)} className={`${BUTTON} border border-zinc-400 bg-white text-zinc-900 hover:border-zinc-900`}>
          Decline
        </button>
        <button type="button" onClick={() => onChoice(true)} className={`${BUTTON} bg-zinc-900 text-white hover:bg-zinc-700`}>
          Accept
        </button>
      </div>
    </div>
  );
}
