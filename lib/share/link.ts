import type { ShareResponse } from "./types";

export type LinkResult = { kind: "ok"; url: string } | { kind: "expired" } | { kind: "error" };

type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

/** Asks the server for a share link for a saved plan and makes it absolute. */
export async function requestShareLink(searchId: string, origin: string, fetchFn: FetchFn, planId?: string): Promise<LinkResult> {
  try {
    const res = await fetchFn("/api/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ searchId, ...(planId ? { planId } : {}) }),
    });
    const body = (await res.json()) as ShareResponse;
    if (body.ok) return { kind: "ok", url: new URL(body.path, origin).toString() };
    return body.reason === "expired" ? { kind: "expired" } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

/** The shared text is the plan title and the link. */
export function shareText(title: string, url: string): string {
  return `${title} ${url}`;
}

export function emailHref(title: string, url: string): string {
  return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(shareText(title, url))}`;
}

export function whatsappHref(title: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(shareText(title, url))}`;
}
