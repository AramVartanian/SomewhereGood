"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import { OwnWordsCard } from "./OwnWordsCard";

const PHONE_QUERY = "(max-width: 639px)";
/** On a phone the keyboard takes the lower half, so the card's button must sit above this share of the screen. */
const PHONE_REACH = 0.55;

/** Scrolls only when needed: the button is too low for a phone keyboard, or off screen on a larger one. */
function scrollCardIntoReach() {
  const card = document.getElementById("own-words");
  const button = card?.querySelector("button[type=submit]");
  if (!card || !button) return;
  const limit = window.matchMedia(PHONE_QUERY).matches ? window.innerHeight * PHONE_REACH : window.innerHeight;
  if (button.getBoundingClientRect().bottom > limit) card.scrollIntoView({ block: "start" });
}

/** The one primary action, a quiet reassurance, and the own-words way in. */
export function LandingActions() {
  const [isOwnWordsOpen, setIsOwnWordsOpen] = useState(false);

  useEffect(() => {
    track("landing_view");
  }, []);

  // Focus has to be set during the tap itself, or iOS will not open the keyboard.
  const toggleOwnWords = () => {
    if (isOwnWordsOpen) {
      setIsOwnWordsOpen(false);
      return;
    }
    flushSync(() => setIsOwnWordsOpen(true));
    document.getElementById("request")?.focus({ preventScroll: true });
    scrollCardIntoReach();
  };

  return (
    <>
      <Link
        href="/start"
        className="press inline-flex min-h-14 items-center gap-2.5 rounded-control bg-red px-9 text-lg font-semibold text-white shadow-[var(--shadow-card)] transition-colors hover:bg-red-dark"
      >
        Start planning <ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" />
      </Link>
      <p className="mt-3 text-sm text-muted">Free. Takes about a minute.</p>

      <button
        type="button"
        aria-expanded={isOwnWordsOpen}
        aria-controls="own-words"
        onClick={toggleOwnWords}
        className="mt-2 inline-flex min-h-11 items-center px-3 text-base font-medium text-red underline decoration-red/40 underline-offset-4 transition-colors hover:decoration-red"
      >
        or describe it in your own words
      </button>
      {isOwnWordsOpen && <OwnWordsCard />}
    </>
  );
}
