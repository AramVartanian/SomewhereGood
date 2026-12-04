export const EVENT_NAMES = [
  "landing_view",
  "search_started",
  "results_shown",
  "card_maps_click",
  "card_website_click",
  "refine",
  "pin",
  "dive_deeper_click",
  "paid_submitted",
  "plan_error",
  "plan_feedback",
  "card_reserve_click",
  "booking_link_open",
  "plan_share",
  "shared_plan_open",
  "shared_plan_cta",
  "book_list_open",
  "rain_switch",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];
export type EventProps = Record<string, string | number | boolean | null>;

/** Fire and forget. Analytics must never break the page. */
export function track(name: EventName, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({ name, props: { ...props, path: window.location.pathname, utm: utmFromUrl() } });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/events", blob)) {
      void fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // Ignore: analytics is best effort.
  }
}

function utmFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const parts = ["utm_source", "utm_medium", "utm_campaign"].map((k) => params.get(k)).filter(Boolean);
  return parts.length ? parts.join("/") : null;
}
