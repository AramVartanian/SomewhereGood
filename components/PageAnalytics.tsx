"use client";

import { Analytics } from "@vercel/analytics/next";
import { withoutPlanIds } from "@/lib/plans/id";

/** Counts page views. A plan's address is the key to that plan, so its id is taken out first. */
export function PageAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: withoutPlanIds(event.url) })} />;
}
