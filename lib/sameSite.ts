const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * True when another website makes a visitor's browser send a writing request.
 * Planning costs money and counts against the visitor, so such a request is refused.
 * Tools that are not browsers send neither header and are held by the rate limits.
 */
export function isForeignWrite(method: string, headers: Headers): boolean {
  if (READS.has(method)) return false;
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = headers.get("origin");
  if (!origin) return false;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  return !URL.canParse(origin) || new URL(origin).host !== host;
}
