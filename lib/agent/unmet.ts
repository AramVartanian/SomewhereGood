import type { Plan } from "@/lib/plan/types";
import type { RouteLeg } from "@/lib/routes/types";
import { TIGHT_WALK_MINUTES, type ReviewIssue } from "./review";

/**
 * Limits the shown plan still breaks after the corrective turn, named in one
 * sentence at the end of the reply. Runs after the route legs are known, so a
 * tight walking limit can be met by a short tram or bus ride.
 */

const MAX_NAMED = 2;

function legFor(issue: Extract<ReviewIssue, { kind: "walk" }>, legs: readonly RouteLeg[]): RouteLeg | undefined {
  return legs.find((l) => l.fromPlaceId === issue.fromId && l.toPlaceId === issue.toId);
}

/** A ride for a tight limit is fine when every walking part of it is inside the limit. */
function shortRide(leg: RouteLeg, limit: number): boolean {
  if (leg.mode !== "transit" || limit >= TIGHT_WALK_MINUTES) return false;
  return leg.segments.filter((s) => s.mode === "walk").every((s) => s.minutes <= limit);
}

/** The walking issue in the light of the real route: gone, kept with the real minutes, or kept as estimated. */
function checkWalk(issue: Extract<ReviewIssue, { kind: "walk" }>, legs: readonly RouteLeg[]): ReviewIssue[] {
  const leg = legFor(issue, legs);
  if (!leg || leg.estimated) return [issue];
  if (leg.mode === "walk") return leg.minutes <= issue.limit ? [] : [{ ...issue, minutes: leg.minutes }];
  return shortRide(leg, issue.limit) ? [] : [issue];
}

/** The issues the real routes do not settle. */
export function remainingIssues(issues: readonly ReviewIssue[], legs: readonly RouteLeg[]): ReviewIssue[] {
  return issues.flatMap((issue) => (issue.kind === "walk" ? checkWalk(issue, legs) : [issue]));
}

function budgetMiss(budgetChf: number | null, inChf = true): string {
  if (!inChf) return "above the price level that fits your budget";
  if (budgetChf === null) return "above your budget";
  return budgetChf === 0 ? "more than the free or almost free plan you asked for" : `above your CHF ${budgetChf} budget`;
}

function clause(issue: ReviewIssue): string {
  if (issue.kind === "closed") return `${issue.placeName} is closed at ${issue.time}${issue.opensAt ? ` (it opens at ${issue.opensAt})` : ""}`;
  if (issue.kind === "budget") return `${issue.placeName} is ${issue.priceText ?? "pricier"}, ${budgetMiss(issue.budgetChf, issue.inChf)}`;
  const miss =
    issue.source === "request"
      ? `over your ${issue.limit} minute limit`
      : issue.source === "vague"
        ? "longer than the short walks you asked for"
        : "longer than the stay central setting allows";
  return `the walk from ${issue.fromName} to ${issue.toName} is about ${issue.minutes} minutes, ${miss}`;
}

/** One sentence naming at most two problems; null when there are none. */
export function unmetSentence(issues: readonly ReviewIssue[]): string | null {
  if (issues.length === 0) return null;
  const text = issues.slice(0, MAX_NAMED).map(clause).join(", and ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** The plan with the sentence added to its reply when a limit is still broken once the routes are known. */
export function withUnmetNote(plan: Plan, issues: readonly ReviewIssue[]): Plan {
  const sentence = unmetSentence(remainingIssues(issues, plan.legs));
  return sentence ? { ...plan, reply: `${plan.reply} ${sentence}` } : plan;
}
