import type { OpenedPlan, OpenPlanResponse, PlanPrefs, PlanProblem } from "./types";

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
const PROBLEMS: readonly PlanProblem[] = ["missing", "limited", "bad_request", "unavailable"];

/** "offline" means the server could not be reached at all. */
export type FetchedPlan = OpenedPlan | { ok: false; reason: PlanProblem | "offline" };

function address(planId: string): string {
  return `/api/plans/${planId}`;
}

function isOpenPlanResponse(body: unknown): body is OpenPlanResponse {
  if (typeof body !== "object" || body === null) return false;
  const { ok, versions, reason } = body as Record<string, unknown>;
  return (ok === true && Array.isArray(versions)) || (ok === false && PROBLEMS.includes(reason as PlanProblem));
}

/** The plan behind an address, with one version filled in: the named one, else the newest. */
export async function fetchPlan(planId: string, searchId?: string, signal?: AbortSignal, fetchFn: FetchFn = fetch): Promise<FetchedPlan> {
  let res: Response;
  try {
    res = await fetchFn(`${address(planId)}${searchId ? `?v=${encodeURIComponent(searchId)}` : ""}`, { cache: "no-store", signal });
  } catch {
    return { ok: false, reason: "offline" };
  }
  const body: unknown = await res.json().catch(() => null);
  return isOpenPlanResponse(body) ? body : { ok: false, reason: "unavailable" };
}

async function succeeds(request: Promise<Response>): Promise<boolean> {
  try {
    return (await request).ok;
  } catch {
    return false;
  }
}

export function savePrefs(planId: string, patch: Partial<PlanPrefs>, fetchFn: FetchFn = fetch): Promise<boolean> {
  return succeeds(fetchFn(address(planId), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }));
}

/** Keepalive, so Delete also arrives when the page is left right after. */
export function deletePlan(planId: string, fetchFn: FetchFn = fetch): Promise<boolean> {
  return succeeds(fetchFn(address(planId), { method: "DELETE", keepalive: true }));
}

/** Keepalive, so Stop also arrives when the page is left right after. */
export function stopRun(planId: string, fetchFn: FetchFn = fetch): Promise<boolean> {
  return succeeds(fetchFn(`${address(planId)}/stop`, { method: "POST", keepalive: true }));
}

/** "A classy sushi dinner" becomes "a-classy-sushi-dinner.pdf". */
export function pdfFileName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "plan"}.pdf`;
}

/** Downloads a version as a PDF file. False when it could not be made. */
export async function downloadPlanPdf(planId: string, searchId: string, title: string): Promise<boolean> {
  try {
    const res = await fetch(`${address(planId)}/pdf?v=${encodeURIComponent(searchId)}`);
    if (!res.ok) return false;
    const url = URL.createObjectURL(await res.blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: pdfFileName(title) });
    document.body.append(link);
    link.click();
    link.remove();
    // The browser needs the address for a moment after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch {
    return false;
  }
}
