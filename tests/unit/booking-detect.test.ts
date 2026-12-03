import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectBooking, type DetectDeps } from "@/lib/booking/detect";
import type { SafeFetchResult } from "@/lib/net/safeFetch";
import * as pages from "./fixtures/booking-html";

const HOME = "https://restaurant.example/";
const TARGET = { placeId: "place-1", websiteUri: HOME };
const WEEK_S = 7 * 24 * 60 * 60;
const HOUR_S = 60 * 60;
const HOME_WITH_LINKS = `<a href="/reservation">Reservieren</a><a href="/tisch">Tisch</a><a href="/buchen">Buchen</a>`;

function page(url: string, html: string): SafeFetchResult {
  return { ok: true, url, html };
}

interface Harness {
  deps: DetectDeps;
  fetchPage: ReturnType<typeof vi.fn<DetectDeps["fetchPage"]>>;
  saved: Map<string, { value: unknown; ttl: number }>;
  clock: { now: number };
}

function harness(site: Record<string, SafeFetchResult>): Harness {
  const saved = new Map<string, { value: unknown; ttl: number }>();
  const clock = { now: 1_000_000 };
  const fetchPage = vi.fn<DetectDeps["fetchPage"]>(async (url) => site[url] ?? { ok: false, reason: "http_status" });
  const store: DetectDeps["store"] = {
    get: async <T>(key: string) => (saved.get(key)?.value as T | undefined) ?? null,
    set: async (key, value, ttl) => {
      saved.set(key, { value, ttl });
    },
  };
  return { deps: { fetchPage, store, now: () => clock.now }, fetchPage, saved, clock };
}

describe("detectBooking", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("detects the system on the homepage and reads no other page", async () => {
    const { deps, fetchPage } = harness({ [HOME]: page(HOME, pages.ALENO_LINK_HTML) });

    const result = await detectBooking(TARGET, deps);

    expect(result?.provider).toBe("aleno");
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("resolves links against the address the site redirected to", async () => {
    const final = "https://www.restaurant.example/de/";
    const { deps } = harness({ [HOME]: page(final, pages.FORATABLE_SCRIPT_ONLY_HTML) });

    const result = await detectBooking(TARGET, deps);

    expect(result).toEqual({ provider: "foratable", bookingUrl: final, contactHref: null });
  });

  it("takes a second look at up to two reservation pages when the homepage shows nothing", async () => {
    const { deps, fetchPage } = harness({
      [HOME]: page(HOME, HOME_WITH_LINKS),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.PLAIN_HTML),
      "https://restaurant.example/tisch": page("https://restaurant.example/tisch", pages.GUESTPLAN_HTML),
    });

    const result = await detectBooking(TARGET, deps);

    expect(result?.provider).toBe("guestplan");
    expect(fetchPage.mock.calls.map(([url]) => url)).toEqual([HOME, "https://restaurant.example/reservation", "https://restaurant.example/tisch"]);
  });

  it("keeps the best result across pages", async () => {
    const { deps } = harness({
      [HOME]: page(HOME, `${pages.CONTACT_HTML}${HOME_WITH_LINKS}`),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.OPENTABLE_LINK_HTML),
      "https://restaurant.example/tisch": page("https://restaurant.example/tisch", pages.FORATABLE_BOOK_HTML),
    });

    const result = await detectBooking(TARGET, deps);

    expect(result?.provider).toBe("foratable");
  });

  it("keeps the homepage's contact details when the other pages show nothing or fail", async () => {
    const { deps } = harness({
      [HOME]: page(HOME, `${pages.CONTACT_HTML}${HOME_WITH_LINKS}`),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.PLAIN_HTML),
    });

    const result = await detectBooking(TARGET, deps);

    expect(result).toEqual({ provider: "contact", bookingUrl: null, contactHref: "tel:+41440000000" });
  });

  it("stores the result for a week, also when nothing was found", async () => {
    const found = harness({ [HOME]: page(HOME, pages.ALENO_LINK_HTML) });
    const nothing = harness({ [HOME]: page(HOME, pages.PLAIN_HTML) });

    await detectBooking(TARGET, found.deps);
    const none = await detectBooking(TARGET, nothing.deps);

    expect(found.saved.get("booking:detect:place-1")?.ttl).toBe(WEEK_S);
    expect(none).toEqual({ provider: "none", bookingUrl: null, contactHref: null });
    expect(nothing.saved.get("booking:detect:place-1")?.ttl).toBe(WEEK_S);
  });

  it("keeps nothing found for an hour only when a second-look page could not be read", async () => {
    const h = harness({
      [HOME]: page(HOME, HOME_WITH_LINKS),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.PLAIN_HTML),
      "https://restaurant.example/tisch": { ok: false, reason: "timeout" },
    });

    const result = await detectBooking(TARGET, h.deps);

    expect(result).toEqual({ provider: "none", bookingUrl: null, contactHref: null });
    expect(h.saved.get("booking:detect:place-1")?.ttl).toBe(HOUR_S);
  });

  it("keeps contact details for an hour only when the budget ran out before the second look", async () => {
    const h = harness({});
    h.fetchPage.mockImplementationOnce(async (url) => {
      h.clock.now += 11_800;
      return page(url, `${pages.CONTACT_HTML}${HOME_WITH_LINKS}`);
    });

    const result = await detectBooking(TARGET, h.deps);

    expect(result?.provider).toBe("contact");
    expect(h.saved.get("booking:detect:place-1")?.ttl).toBe(HOUR_S);
  });

  it("keeps a booking system for a week even when another second-look page failed", async () => {
    const h = harness({
      [HOME]: page(HOME, HOME_WITH_LINKS),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.GUESTPLAN_HTML),
    });

    const result = await detectBooking(TARGET, h.deps);

    expect(result?.provider).toBe("guestplan");
    expect(h.saved.get("booking:detect:place-1")?.ttl).toBe(WEEK_S);
  });

  it("keeps nothing found for a week when every second-look page was read", async () => {
    const h = harness({
      [HOME]: page(HOME, HOME_WITH_LINKS),
      "https://restaurant.example/reservation": page("https://restaurant.example/reservation", pages.PLAIN_HTML),
      "https://restaurant.example/tisch": page("https://restaurant.example/tisch", pages.PLAIN_HTML),
    });

    await detectBooking(TARGET, h.deps);

    expect(h.saved.get("booking:detect:place-1")?.ttl).toBe(WEEK_S);
  });

  it("answers from the store without reading the site again", async () => {
    const { deps, fetchPage } = harness({ [HOME]: page(HOME, pages.PLAIN_HTML) });

    const first = await detectBooking(TARGET, deps);
    const second = await detectBooking(TARGET, deps);

    expect(second).toEqual(first);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("returns null for a site that cannot be read and remembers that for an hour only", async () => {
    const { deps, fetchPage, saved } = harness({ [HOME]: { ok: false, reason: "timeout" } });

    const first = await detectBooking(TARGET, deps);
    const second = await detectBooking(TARGET, deps);

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(saved.get("booking:detect:place-1")?.ttl).toBe(HOUR_S);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("ignores a stored value with an unexpected shape", async () => {
    const { deps, fetchPage, saved } = harness({ [HOME]: page(HOME, pages.GUESTPLAN_HTML) });
    saved.set("booking:detect:place-1", { value: { version: 1, detection: { provider: "made-up" } }, ttl: 1 });

    const result = await detectBooking(TARGET, deps);

    expect(result?.provider).toBe("guestplan");
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("still answers when the store fails", async () => {
    const { deps } = harness({ [HOME]: page(HOME, pages.GUESTPLAN_HTML) });
    const broken: DetectDeps = {
      ...deps,
      store: {
        get: async () => {
          throw new Error("store down");
        },
        set: async () => {
          throw new Error("store down");
        },
      },
    };

    const result = await detectBooking(TARGET, broken);

    expect(result?.provider).toBe("guestplan");
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("treats a page reader that throws as an unreadable site", async () => {
    const { deps } = harness({});
    const throwing: DetectDeps = {
      ...deps,
      fetchPage: async () => {
        throw new Error("unexpected");
      },
    };

    expect(await detectBooking(TARGET, throwing)).toBeNull();
  });

  it("gives each page only the time left in the twelve second budget", async () => {
    const h = harness({ [HOME]: page(HOME, HOME_WITH_LINKS) });
    h.fetchPage.mockImplementationOnce(async (url) => {
      h.clock.now += 7_000;
      return page(url, HOME_WITH_LINKS);
    });

    await detectBooking(TARGET, h.deps);

    expect(h.fetchPage.mock.calls.map(([, opts]) => opts.timeoutMs)).toEqual([12_000, 5_000, 5_000]);
  });

  it("does not start a second look once the budget is used up", async () => {
    const h = harness({});
    h.fetchPage.mockImplementationOnce(async (url) => {
      h.clock.now += 11_800;
      return page(url, HOME_WITH_LINKS);
    });

    const result = await detectBooking(TARGET, h.deps);

    expect(result).toEqual({ provider: "none", bookingUrl: null, contactHref: null });
    expect(h.fetchPage).toHaveBeenCalledTimes(1);
  });

  it("works with the default store and reader wiring", async () => {
    const result = await detectBooking({ placeId: "place-default", websiteUri: "http://not-https.example/" });

    expect(result).toBeNull();
  });
});
