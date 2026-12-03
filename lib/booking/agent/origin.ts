/**
 * Which origin the booking agent's browser may be sent to. A request's own
 * address comes from its Host header, which the caller chooses, so it is only
 * believed when it names this machine or the deployment itself.
 */

const LOCAL_HOSTNAMES: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);

export interface DeploymentHosts {
  VERCEL_URL?: string;
  VERCEL_BRANCH_URL?: string;
}

/** The request's origin when its host is local (any port) or the deployment's own; otherwise null. */
export function pinnedOrigin(requestUrl: string, hosts: DeploymentHosts): string | null {
  if (!URL.canParse(requestUrl)) return null;
  const url = new URL(requestUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (LOCAL_HOSTNAMES.has(url.hostname)) return url.origin;
  const own = [hosts.VERCEL_URL, hosts.VERCEL_BRANCH_URL].flatMap((host) => (host ? [host.toLowerCase()] : []));
  return own.includes(url.host.toLowerCase()) ? url.origin : null;
}
