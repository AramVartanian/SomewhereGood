import { describe, expect, it, vi } from "vitest";
import { isPublicAddress } from "@/lib/net/address";
import { MAX_BODY_BYTES, safeFetch, type LookupAll, type PinnedFetch } from "@/lib/net/safeFetch";

const PUBLIC_V4 = { address: "93.184.216.34", family: 4 };
const publicLookup: LookupAll = async () => [PUBLIC_V4];

function htmlResponse(html: string, headers: Record<string, string> = {}): Response {
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
}

function redirect(location: string | null, status = 302): Response {
  return new Response(null, { status, headers: location ? { location } : {} });
}

function fetchReturning(...responses: Response[]): ReturnType<typeof vi.fn<PinnedFetch>> {
  const queue = [...responses];
  return vi.fn<PinnedFetch>(async () => queue.shift() ?? htmlResponse("<p>end</p>"));
}

describe("isPublicAddress", () => {
  it.each([
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "127.0.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "100.127.255.255",
    "0.0.0.0",
    "224.0.0.1",
    "239.255.255.255",
    "255.255.255.255",
    "198.18.0.1",
    "192.0.2.1",
    "::",
    "::1",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "fec0::1",
    "ff02::1",
    "::ffff:10.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::10.0.0.1",
    "64:ff9b::a00:1",
    "2002:c0a8:101::1",
    "2001:db8::1",
    "2001:0:1234::1",
    "fe80::1%eth0",
    "not-an-address",
    "",
  ])("refuses %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(["93.184.216.34", "8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111", "2a00:1450:400a:800::200e", "::ffff:8.8.8.8", "2001:4860:4860:0:0:0:0:8888"])(
    "allows %s",
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );
});

describe("safeFetch address checks", () => {
  it.each([
    ["not a url", "invalid_url"],
    ["http://restaurant.example/", "not_https"],
    ["ftp://restaurant.example/", "not_https"],
    ["https://user:secret@restaurant.example/", "credentials"],
    ["https://restaurant.example:8443/", "port"],
    ["https://127.0.0.1/", "private_address"],
    ["https://192.168.0.10/admin", "private_address"],
    ["https://[::1]/", "private_address"],
    ["https://[fd00::1]/", "private_address"],
    ["https://[::ffff:10.0.0.1]/", "private_address"],
    ["https://2130706433/", "private_address"],
  ])("refuses %s as %s without any request", async (url, reason) => {
    const fetch = fetchReturning();
    const lookup = vi.fn<LookupAll>(publicLookup);

    const result = await safeFetch(url, { lookup, fetch });

    expect(result).toEqual({ ok: false, reason });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a name when any of its addresses is private", async () => {
    const fetch = fetchReturning();
    const lookup: LookupAll = async () => [PUBLIC_V4, { address: "10.0.0.5", family: 4 }];

    const result = await safeFetch("https://restaurant.example/", { lookup, fetch });

    expect(result).toEqual({ ok: false, reason: "private_address" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports a failed or empty lookup as dns_failed", async () => {
    const failing: LookupAll = async () => {
      throw new Error("ENOTFOUND");
    };

    const failed = await safeFetch("https://restaurant.example/", { lookup: failing, fetch: fetchReturning() });
    const empty = await safeFetch("https://restaurant.example/", { lookup: async () => [], fetch: fetchReturning() });

    expect(failed).toEqual({ ok: false, reason: "dns_failed" });
    expect(empty).toEqual({ ok: false, reason: "dns_failed" });
  });

  it("connects to the address that was checked, with a generic identity and no cookies", async () => {
    const fetch = fetchReturning(htmlResponse("<p>hi</p>"));

    await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    const [url, target, init] = fetch.mock.calls[0] ?? [];
    expect(url?.href).toBe("https://restaurant.example/");
    expect(target).toEqual(PUBLIC_V4);
    expect(init?.headers["User-Agent"]).toBe("Mozilla/5.0 (compatible; restaurant-site-reader)");
    expect(Object.keys(init?.headers ?? {}).map((name) => name.toLowerCase())).not.toContain("cookie");
  });

  it("uses a public IP literal directly without a lookup", async () => {
    const lookup = vi.fn<LookupAll>(publicLookup);
    const fetch = fetchReturning(htmlResponse("<p>hi</p>"));

    const result = await safeFetch("https://93.184.216.34/", { lookup, fetch });

    expect(result.ok).toBe(true);
    expect(lookup).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]?.[1]).toEqual({ address: "93.184.216.34", family: 4 });
  });
});

describe("safeFetch redirects", () => {
  it("follows redirects and returns the final address", async () => {
    const fetch = fetchReturning(redirect("https://www.restaurant.example/"), redirect("/de/", 301), htmlResponse("<h1>Willkommen</h1>"));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: true, url: "https://www.restaurant.example/de/", html: "<h1>Willkommen</h1>" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("stops after three redirects", async () => {
    const hops = [1, 2, 3, 4].map((step) => redirect(`https://restaurant.example/${step}`));
    const fetch = fetchReturning(...hops);

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: false, reason: "too_many_redirects" });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("checks every hop again: a redirect to a private name is refused", async () => {
    const fetch = fetchReturning(redirect("https://internal.example/"));
    const lookup: LookupAll = async (hostname) => (hostname === "internal.example" ? [{ address: "10.0.0.7", family: 4 }] : [PUBLIC_V4]);

    const result = await safeFetch("https://restaurant.example/", { lookup, fetch });

    expect(result).toEqual({ ok: false, reason: "private_address" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["http://restaurant.example/", "not_https"],
    ["https://169.254.169.254/latest/meta-data", "private_address"],
    ["https://restaurant.example:8080/", "port"],
    ["https://a:b@restaurant.example/", "credentials"],
    ["https://[bad", "bad_redirect"],
    [null, "bad_redirect"],
  ])("refuses a redirect to %s as %s", async (location, reason) => {
    const fetch = fetchReturning(redirect(location));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: false, reason });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("safeFetch responses", () => {
  it("accepts xhtml and honours the declared charset", async () => {
    const latin1 = new Uint8Array([0x3c, 0x70, 0x3e, 0x7a, 0xfc, 0x72, 0x69, 0x3c, 0x2f, 0x70, 0x3e]);
    const fetch = fetchReturning(new Response(latin1, { headers: { "content-type": "application/xhtml+xml; charset=ISO-8859-1" } }));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: true, url: "https://restaurant.example/", html: "<p>züri</p>" });
  });

  it("falls back to utf-8 for an unknown charset and handles an empty body", async () => {
    const odd = fetchReturning(htmlResponse("<p>ok</p>", { "content-type": "text/html; charset=made-up" }));
    const empty = fetchReturning(new Response(null, { status: 200, headers: { "content-type": "text/html" } }));

    const oddResult = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch: odd });
    const emptyResult = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch: empty });

    expect(oddResult).toMatchObject({ ok: true, html: "<p>ok</p>" });
    expect(emptyResult).toMatchObject({ ok: true, html: "" });
  });

  it.each([
    [new Response("{}", { headers: { "content-type": "application/json" } }), "not_html"],
    [new Response("x", { headers: {} }), "not_html"],
    [new Response("gone", { status: 404, headers: { "content-type": "text/html" } }), "http_status"],
    [new Response("oops", { status: 500, headers: { "content-type": "text/html" } }), "http_status"],
    [new Response(null, { status: 304 }), "http_status"],
  ])("refuses an unusable response as %#", async (response, reason) => {
    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch: fetchReturning(response) });

    expect(result).toEqual({ ok: false, reason });
  });

  it("refuses a body over the size cap by its declared length", async () => {
    const fetch = fetchReturning(htmlResponse("<p>small</p>", { "content-length": String(MAX_BODY_BYTES + 1) }));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: false, reason: "too_large" });
  });

  it("refuses a streamed body that grows past the cap instead of returning part of it", async () => {
    const chunk = new Uint8Array(256 * 1024).fill(0x61);
    let sent = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(chunk);
      },
      cancel() {
        cancelled = true;
      },
    });
    const fetch = fetchReturning(new Response(endless, { headers: { "content-type": "text/html" } }));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: false, reason: "too_large" });
    expect(sent).toBeLessThan(12);
    expect(cancelled).toBe(true);
  });

  it("reports a failed connection as network", async () => {
    const fetch: PinnedFetch = async () => {
      throw new Error("ECONNRESET");
    };

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch });

    expect(result).toEqual({ ok: false, reason: "network" });
  });
});

describe("safeFetch time limit", () => {
  it("gives up on a server that never answers", async () => {
    const fetch: PinnedFetch = () => new Promise<Response>(() => undefined);

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch, timeoutMs: 20 });

    expect(result).toEqual({ ok: false, reason: "timeout" });
  });

  it("gives up on a lookup that never answers", async () => {
    const lookup: LookupAll = () => new Promise<never>(() => undefined);

    const result = await safeFetch("https://restaurant.example/", { lookup, fetch: fetchReturning(), timeoutMs: 20 });

    expect(result).toEqual({ ok: false, reason: "timeout" });
  });

  it("gives up on a body that stalls", async () => {
    const stalled = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("<p>"));
      },
    });
    const fetch = fetchReturning(new Response(stalled, { headers: { "content-type": "text/html" } }));

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch, timeoutMs: 20 });

    expect(result).toEqual({ ok: false, reason: "timeout" });
  });

  it("reports timeout when the connection is cut because time ran out", async () => {
    const fetch: PinnedFetch = (_url, _target, init) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("aborted")));
      });

    const result = await safeFetch("https://restaurant.example/", { lookup: publicLookup, fetch, timeoutMs: 20 });

    expect(result).toEqual({ ok: false, reason: "timeout" });
  });
});
