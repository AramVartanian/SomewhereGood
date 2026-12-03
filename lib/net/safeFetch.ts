import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import https from "node:https";
import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { isPublicAddress } from "@/lib/net/address";

/**
 * Reads a public web page whose address came from outside (a restaurant's
 * website). Everything here assumes the address and the page are hostile.
 *
 * DNS rebinding: checking a name and then connecting to it are two lookups,
 * and an attacker's DNS can answer the second one with a private address.
 * The default request below closes that gap by connecting to the exact
 * address that was checked (the TLS name and Host header stay the hostname).
 * A caller that injects its own `fetch` must use the given address too.
 * On top of that every redirect hop is resolved and checked again, a name is
 * refused when any of its addresses is private, and only port 443 is used.
 */

export const SAFE_FETCH_FAILURES = [
  "invalid_url",
  "not_https",
  "credentials",
  "port",
  "private_address",
  "dns_failed",
  "bad_redirect",
  "too_many_redirects",
  "http_status",
  "not_html",
  "too_large",
  "timeout",
  "network",
] as const;
export type SafeFetchFailure = (typeof SAFE_FETCH_FAILURES)[number];

export type SafeFetchResult = { ok: true; url: string; html: string } | { ok: false; reason: SafeFetchFailure };

export interface ResolvedAddress {
  address: string;
  family: number;
}

export type LookupAll = (hostname: string) => Promise<ResolvedAddress[]>;

export interface PageRequestInit {
  headers: Record<string, string>;
  signal: AbortSignal;
}

/** Requests `url` from `target`, the address that passed the checks. Must not follow redirects. */
export type PinnedFetch = (url: URL, target: ResolvedAddress, init: PageRequestInit) => Promise<Response>;

export interface SafeFetchOptions {
  lookup?: LookupAll;
  fetch?: PinnedFetch;
  /** Total time for all hops and the body; capped at the default. */
  timeoutMs?: number;
}

export const MAX_REDIRECTS = 3;
export const DEFAULT_TIMEOUT_MS = 8_000;
export const MAX_BODY_BYTES = 1_500_000;
const HTTPS_PORT = 443;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTML_TYPES = ["text/html", "application/xhtml+xml"];
const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent": "Mozilla/5.0 (compatible; restaurant-site-reader)",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "de-CH,de;q=0.9,en;q=0.8",
  "Accept-Encoding": "gzip, deflate, br",
};

class Refusal extends Error {
  constructor(readonly reason: SafeFetchFailure) {
    super(reason);
    this.name = "Refusal";
  }
}

function checkedUrl(url: URL): URL {
  if (url.protocol !== "https:") throw new Refusal("not_https");
  if (url.username || url.password) throw new Refusal("credentials");
  if (url.port !== "") throw new Refusal("port");
  return url;
}

function parseUrl(raw: string): URL {
  if (!URL.canParse(raw)) throw new Refusal("invalid_url");
  return checkedUrl(new URL(raw));
}

/** Rejects as soon as the time is up, also for work that cannot be cancelled itself. */
function withAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Refusal("timeout"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Refusal("timeout"));
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

async function resolveTarget(url: URL, lookup: LookupAll, signal: AbortSignal): Promise<ResolvedAddress> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(host);
  if (family !== 0) {
    if (!isPublicAddress(host)) throw new Refusal("private_address");
    return { address: host, family };
  }
  let addresses: ResolvedAddress[];
  try {
    addresses = await withAbort(lookup(host), signal);
  } catch (error: unknown) {
    throw error instanceof Refusal ? error : new Refusal("dns_failed");
  }
  const [first] = addresses;
  if (!first) throw new Refusal("dns_failed");
  if (!addresses.every((entry) => isPublicAddress(entry.address))) throw new Refusal("private_address");
  return first;
}

/** The next address when the response is a redirect, checked like the first one; null otherwise. */
function redirectTarget(response: Response, from: URL): URL | null {
  if (!REDIRECT_STATUSES.has(response.status)) return null;
  const location = response.headers.get("location");
  if (!location || !URL.canParse(location, from)) throw new Refusal("bad_redirect");
  return checkedUrl(new URL(location, from));
}

function decoderFor(contentType: string): TextDecoder {
  const charset = /charset\s*=\s*"?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) return new TextDecoder();
  try {
    return new TextDecoder(charset);
  } catch {
    return new TextDecoder();
  }
}

async function readHtml(response: Response, signal: AbortSignal): Promise<string> {
  if (!response.ok) throw new Refusal("http_status");
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!HTML_TYPES.some((type) => contentType.startsWith(type))) throw new Refusal("not_html");
  if (Number(response.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw new Refusal("too_large");
  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = decoderFor(contentType);
  let html = "";
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await withAbort(reader.read(), signal);
      if (done) return html + decoder.decode();
      received += value.byteLength;
      if (received > MAX_BODY_BYTES) throw new Refusal("too_large");
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    // Stops the download when we give up early; a no-op once the body is finished.
    reader.cancel().catch(() => undefined);
  }
}

async function discard(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The connection is already gone, which is what we wanted.
  }
}

function reasonFor(error: unknown, signal: AbortSignal): SafeFetchFailure {
  if (error instanceof Refusal) return error.reason;
  return signal.aborted ? "timeout" : "network";
}

async function followToPage(start: URL, lookup: LookupAll, fetchPage: PinnedFetch, signal: AbortSignal): Promise<SafeFetchResult> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const target = await resolveTarget(url, lookup, signal);
    const response = await withAbort(fetchPage(url, target, { headers: REQUEST_HEADERS, signal }), signal);
    try {
      const next = redirectTarget(response, url);
      if (!next) return { ok: true, url: url.href, html: await readHtml(response, signal) };
      url = next;
    } finally {
      await discard(response);
    }
  }
  throw new Refusal("too_many_redirects");
}

/** Fetches one public HTML page. Expected failures come back as a reason, never as an exception. */
export async function safeFetch(rawUrl: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const timeoutMs = Math.max(1, Math.min(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS));
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return await followToPage(parseUrl(rawUrl), opts.lookup ?? systemLookup, opts.fetch ?? pinnedHttpsFetch, signal);
  } catch (error: unknown) {
    return { ok: false, reason: reasonFor(error, signal) };
  }
}

/* ---------- Defaults that touch the network ---------- */

const systemLookup: LookupAll = (hostname) => dnsLookup(hostname, { all: true });

function toHeaders(message: IncomingMessage, isDecoded: boolean): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (value === undefined) continue;
    if (isDecoded && (name === "content-encoding" || name === "content-length")) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

function decoded(message: IncomingMessage): { stream: Readable; isDecoded: boolean } {
  const encoding = (message.headers["content-encoding"] ?? "").trim().toLowerCase();
  const unpack = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : encoding === "deflate" ? createInflate() : null;
  if (!unpack) return { stream: message, isDecoded: false };
  message.on("error", (error) => unpack.destroy(error));
  return { stream: message.pipe(unpack), isDecoded: true };
}

function toResponse(message: IncomingMessage): Response {
  const status = message.statusCode ?? 0;
  const hasBody = status >= 200 && status < 300 && status !== 204 && status !== 205;
  if (!hasBody) {
    message.destroy();
    return new Response(null, { status, headers: toHeaders(message, false) });
  }
  const { stream, isDecoded } = decoded(message);
  const body = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
  return new Response(body, { status, headers: toHeaders(message, isDecoded) });
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | ResolvedAddress[], family?: number) => void;

/** One GET over TLS to the checked address. No redirects, no cache, no cookies, no shared connection. */
const pinnedHttpsFetch: PinnedFetch = (url, target, init) =>
  new Promise<Response>((resolve, reject) => {
    const pinnedLookup = (_hostname: string, options: { all?: boolean }, callback: LookupCallback) => {
      if (options.all) callback(null, [target]);
      else callback(null, target.address, target.family);
    };
    const request = https.request(
      {
        hostname: url.hostname.replace(/^\[|\]$/g, ""),
        port: HTTPS_PORT,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: init.headers,
        signal: init.signal,
        agent: false,
        lookup: pinnedLookup,
      },
      (message) => {
        try {
          resolve(toResponse(message));
        } catch (error: unknown) {
          message.destroy();
          reject(error);
        }
      },
    );
    request.on("error", reject);
    request.end();
  });
