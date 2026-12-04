import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isFixtureMode } from "@/lib/env";
import { getPlace } from "@/lib/places/client";
import { getFixturePlace } from "@/lib/plan/fixture";
import type { Plan } from "@/lib/plan/types";
import { check, clientIp } from "@/lib/ratelimit";
import { isShareId } from "@/lib/share/id";
import { loadSharedPlan } from "@/lib/share/load";
import { PAGE_CONTAINER } from "@/components/SiteHeader";
import { SharedPlan } from "@/components/share/SharedPlan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

type SharedResult = { status: "ok"; plan: Plan } | { status: "missing" } | { status: "limited" };

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Once per request: metadata and page share the lookup and the rate limit. */
const loadShared = cache(async (id: string): Promise<SharedResult> => {
  if (!isShareId(id)) return { status: "missing" };
  const limit = await check("shareView", clientIp(await headers()));
  if (!limit.ok) return { status: "limited" };
  // Fixture mode (tests only) has no Google key and reads the sample places instead.
  const fetchPlace = isFixtureMode() ? getFixturePlace : getPlace;
  const plan = await loadSharedPlan(id, new Date(), fetchPlace);
  return plan ? { status: "ok", plan } : { status: "missing" };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const result = await loadShared((await params).id);
  const title = result.status === "ok" ? `${result.plan.title} · Somewhere Good` : "A shared plan · Somewhere Good";
  return { title, robots: { index: false, follow: false } };
}

export default async function SharedPlanPage({ params }: PageProps) {
  const result = await loadShared((await params).id);
  if (result.status === "missing") notFound();
  if (result.status === "limited") {
    return (
      <main className={`${PAGE_CONTAINER} max-w-[680px] py-16`}>
        <h1 className="t-title">Give it a moment</h1>
        <p className="mt-3 text-base text-muted">A lot of plans were opened from here in the last hour. Try this link again in a little while.</p>
      </main>
    );
  }
  return <SharedPlan plan={result.plan} />;
}
