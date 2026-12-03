import { describe, expect, it } from "vitest";
import { candidateLinks, detectProvider } from "@/lib/booking/providers";
import * as pages from "./fixtures/booking-html";

const BASE = "https://restaurant.example/";
const ALENO_PAGE = "https://mytools.aleno.me/reservations/v2.0/reservations.html";
const NOTHING = { provider: "none", bookingUrl: null, contactHref: null };

function keyOf(url: string | null): string | null {
  return url ? new URL(url).searchParams.get("k") : null;
}

describe("detectProvider: aleno", () => {
  it("finds the reservation link and keeps only the key and locale", () => {
    const result = detectProvider(pages.ALENO_LINK_HTML, BASE);

    const url = new URL(result.bookingUrl ?? "");
    expect(result.provider).toBe("aleno");
    expect(`${url.origin}${url.pathname}`).toBe(ALENO_PAGE);
    expect([...url.searchParams.keys()]).toEqual(["k", "locale"]);
    expect(url.searchParams.get("k")).toBe(pages.ALENO_KEY);
    expect(url.searchParams.get("locale")).toBe("de");
  });

  it("reads an uppercase iframe with single quotes and numeric entities", () => {
    const result = detectProvider(pages.ALENO_IFRAME_MESSY_HTML, BASE);

    expect(result.provider).toBe("aleno");
    expect(keyOf(result.bookingUrl)).toBe(pages.ALENO_KEY);
    expect(new URL(result.bookingUrl ?? "").searchParams.get("locale")).toBe("en-GB");
  });

  it("points at the restaurant's own page when only the aleno script is there", () => {
    const result = detectProvider(pages.ALENO_SCRIPT_ONLY_HTML, "https://restaurant.example/de/#top");

    expect(result).toEqual({ provider: "aleno", bookingUrl: "https://restaurant.example/de/", contactHref: null });
  });

  it("ignores a commented-out foratable button next to a live aleno link", () => {
    const result = detectProvider(pages.COMMENTED_FORATABLE_WITH_ALENO_HTML, BASE);

    expect(result.provider).toBe("aleno");
    expect(keyOf(result.bookingUrl)).toBe(pages.ALENO_KEY);
  });

  it("finds nothing when the only booking link is inside a comment", () => {
    expect(detectProvider(pages.COMMENTED_ONLY_HTML, BASE)).toEqual(NOTHING);
    expect(detectProvider(`<p>x</p><!-- <a href="https://foratable.com/reserve/restaurant/${pages.FORATABLE_ID}/">old`, BASE)).toEqual(NOTHING);
  });

  it("does not accept an aleno page without a usable key", () => {
    const html = `<a href="${ALENO_PAGE}?k=">a</a><a href="${ALENO_PAGE}?k=%3Cscript%3E">b</a><a href="${ALENO_PAGE}">c</a>`;

    expect(detectProvider(html, BASE)).toEqual(NOTHING);
  });

  it("drops a locale that does not look like one", () => {
    const html = `<a href="${ALENO_PAGE}?k=${encodeURIComponent(pages.ALENO_KEY)}&locale=../../x">a</a>`;

    const result = detectProvider(html, BASE);

    expect([...new URL(result.bookingUrl ?? "").searchParams.keys()]).toEqual(["k"]);
  });
});

describe("detectProvider: foratable", () => {
  it.each([
    [pages.FORATABLE_RESERVE_HTML, `https://foratable.com/reserve/restaurant/${pages.FORATABLE_ID}/?lang=de`],
    [pages.FORATABLE_BOOK_HTML, `https://www.foratable.com/book/restaurant/${pages.FORATABLE_ID}`],
    [pages.FORATABLE_GUEST_HTML, `https://guest.foratable.com/restaurants/${pages.FORATABLE_ID}`],
    [pages.FORATABLE_ATTRIBUTE_HTML, `https://foratable.com/reserve/restaurant/${pages.FORATABLE_ID}/`],
    [pages.INLINE_SCRIPT_HTML, `https://foratable.com/reserve/restaurant/${pages.FORATABLE_ID}/`],
  ])("finds the booking page in fixture %#", (html, bookingUrl) => {
    expect(detectProvider(html, BASE)).toEqual({ provider: "foratable", bookingUrl, contactHref: null });
  });

  it("points at the restaurant's own page when only the widget script is there", () => {
    expect(detectProvider(pages.FORATABLE_SCRIPT_ONLY_HTML, BASE)).toEqual({ provider: "foratable", bookingUrl: BASE, contactHref: null });
  });

  it("does not treat other foratable pages as a booking page", () => {
    const html = `<a href="https://www.foratable.com/">Powered by foratable</a><a href="https://foratable.com/reserve/restaurant/short/">x</a>`;

    expect(detectProvider(html, BASE)).toEqual(NOTHING);
  });
});

describe("detectProvider: other systems", () => {
  it.each([
    [pages.GUESTPLAN_HTML, "guestplan", "https://zum-beispiel.guestplan.io/"],
    [pages.THEFORK_WIDGET_HTML, "thefork", "https://widget.thefork.com/123456-abc"],
    [pages.THEFORK_LINK_HTML, "thefork", "https://www.thefork.ch/restaurant/beispiel-r12345"],
    [pages.OPENTABLE_LOADER_HTML, "opentable", "https://www.opentable.de/restref/client/?rid=987654"],
    [pages.OPENTABLE_LINK_HTML, "opentable", "https://www.opentable.com/r/example-place-zurich"],
    [pages.OPENTABLE_RESTREF_HTML, "opentable", "https://www.opentable.co.uk/restref/client/?rid=4321"],
  ])("recognises fixture %# as %s", (html, provider, bookingUrl) => {
    expect(detectProvider(html, BASE)).toEqual({ provider, bookingUrl, contactHref: null });
  });

  it("prefers foratable over guestplan and opentable when several appear", () => {
    expect(detectProvider(pages.SEVERAL_PROVIDERS_HTML, BASE).provider).toBe("foratable");
  });

  it("prefers aleno over everything else", () => {
    const html = `${pages.SEVERAL_PROVIDERS_HTML}${pages.ALENO_LINK_HTML}`;

    expect(detectProvider(html, BASE).provider).toBe("aleno");
  });

  it("ignores opentable addresses without a restaurant id", () => {
    const html = `<a href="https://www.opentable.com/">OpenTable</a><script src="https://www.opentable.com/widget/reservation/loader?rid=abc"></script>`;

    expect(detectProvider(html, BASE)).toEqual(NOTHING);
  });
});

describe("detectProvider: contact details and nothing", () => {
  it("prefers the phone number over the email address", () => {
    expect(detectProvider(pages.CONTACT_HTML, BASE)).toEqual({ provider: "contact", bookingUrl: null, contactHref: "tel:+41440000000" });
  });

  it("falls back to the email address and drops its query", () => {
    expect(detectProvider(pages.MAIL_ONLY_HTML, BASE)).toEqual({ provider: "contact", bookingUrl: null, contactHref: "mailto:hello@restaurant.example" });
    expect(detectProvider(`<a href="mailto:hello@restaurant.example?subject=Hi&body=x">m</a>`, BASE).contactHref).toBe("mailto:hello@restaurant.example");
  });

  it("takes an email address that reads like the restaurant's own, by address or by link text", () => {
    const byText = `<a href="mailto:anna@restaurant.example">Reservations by email</a>`;
    const byAddress = `<a href="mailto:tisch@restaurant.example">Mail</a>`;
    const plainMailbox = `<a href="mailto:mail@restaurant.example"><img src="x.png"></a>`;

    expect(detectProvider(byText, BASE).contactHref).toBe("mailto:anna@restaurant.example");
    expect(detectProvider(byAddress, BASE).contactHref).toBe("mailto:tisch@restaurant.example");
    expect(detectProvider(plainMailbox, BASE).contactHref).toBe("mailto:mail@restaurant.example");
  });

  it("skips email addresses of other people and takes the next fitting one", () => {
    const html = `
      <a href="mailto:webmaster@agency.example">Site by Agency</a>
      <a href="mailto:press@group.example">Press</a>
      <a href="mailto:jobs@osteria.example">Jobs</a>
      <a href="mailto:reservation@restaurant.example">Write</a>`;

    expect(detectProvider(html, BASE).contactHref).toBe("mailto:reservation@restaurant.example");
    expect(detectProvider(`<a href="mailto:webmaster@agency.example">Site by Agency</a>`, BASE)).toEqual(NOTHING);
  });

  it("never takes an email link with several recipients", () => {
    const html = `<a href="mailto:info@restaurant.example,boss@other.example">Contact</a><a href="mailto:info@restaurant.example;x@other.example">Contact</a><a href="mailto:info@restaurant.example%2Cy@other.example">Contact</a>`;

    expect(detectProvider(html, BASE)).toEqual(NOTHING);
  });

  it("still takes the first phone number anywhere, before any email", () => {
    const html = `<a href="mailto:info@restaurant.example">Info</a>${"<a href='/x'>x</a>".repeat(300)}<a href="tel:+41 44 000 00 00">Call</a>`;

    expect(detectProvider(html, BASE).contactHref).toBe("tel:+41440000000");
  });

  it("ignores contact links that are not a plain number or address", () => {
    const html = `<a href="tel:call-us-now">x</a><a href="tel:%E0%A4%A">y</a><a href="mailto:?subject=x">z</a><a href="mailto:a@b">w</a>`;

    expect(detectProvider(html, BASE)).toEqual(NOTHING);
  });

  it("finds nothing on a plain page or an empty one", () => {
    expect(detectProvider(pages.PLAIN_HTML, BASE)).toEqual(NOTHING);
    expect(detectProvider("", BASE)).toEqual(NOTHING);
  });

  it("finds nothing when the page address is not plain https", () => {
    expect(detectProvider(pages.GUESTPLAN_HTML, "http://restaurant.example/")).toEqual(NOTHING);
    expect(detectProvider(pages.GUESTPLAN_HTML, "nonsense")).toEqual(NOTHING);
    expect(detectProvider(pages.GUESTPLAN_HTML, "https://u:p@restaurant.example/")).toEqual(NOTHING);
  });
});

describe("detectProvider: hostile and broken pages", () => {
  it("never returns an address on a look-alike host, an http address or a script address", () => {
    expect(detectProvider(pages.HOSTILE_HTML, BASE)).toEqual(NOTHING);
  });

  it("survives unbalanced quotes and stray brackets", () => {
    const result = detectProvider(pages.BROKEN_MARKUP_HTML, BASE);

    expect(result.provider).toBe("guestplan");
    expect(new URL(result.bookingUrl ?? "").hostname).toBe("zum-beispiel.guestplan.io");
  });

  it("reads attributes without quotes, without values and with odd spacing", () => {
    const html = `<a hidden class=btn href=https://zum-beispiel.guestplan.io/ / >Reserve</a><a href`;

    expect(detectProvider(html, BASE).bookingUrl).toBe("https://zum-beispiel.guestplan.io/");
  });

  it("stays fast on a large page full of unclosed quotes", () => {
    const html = `<a title="x `.repeat(60_000) + pages.GUESTPLAN_HTML;
    const startedAt = Date.now();

    detectProvider(html, BASE);
    candidateLinks(html, BASE);

    expect(Date.now() - startedAt).toBeLessThan(1_500);
  });

  it("leaves unknown or malformed entities as they are", () => {
    const html = `<a href="https://zum-beispiel.guestplan.io/?a=1&bogus;b=&#x41;&#66;&#0;">x</a>`;

    // "&#0;" is not a character, so it stays as text and its "#" starts a fragment, which is dropped.
    expect(detectProvider(html, BASE).bookingUrl).toBe("https://zum-beispiel.guestplan.io/?a=1&bogus;b=AB&");
  });
});

describe("candidateLinks", () => {
  it("returns up to two same-site pages that look like the reservation page, strongest first", () => {
    const links = candidateLinks(pages.CANDIDATES_HTML, "https://restaurant.example/");

    expect(links).toEqual(["https://restaurant.example/reservation?x=1&y=2", "https://restaurant.example/tisch"]);
  });

  it("falls back to weaker English matches", () => {
    const html = `<a href="/en/book-a-table">Visit</a><a href="/kontakt">Kontakt</a><A HREF='/x'>Book now</A>`;

    expect(candidateLinks(html, BASE)).toEqual(["https://restaurant.example/en/book-a-table", "https://restaurant.example/x"]);
  });

  it("skips other sites, files, the page itself and commented-out links", () => {
    const html = `
      <a href="https://other.example/reservation">Reservation</a>
      <a href="/reservation.pdf">Reservation form</a>
      <a href="#reservation">Reservation</a>
      <a href="mailto:reservation@restaurant.example">Reservation</a>
      <!-- <a href="/old-reservation">Reservation</a> -->`;

    expect(candidateLinks(html, BASE)).toEqual([]);
  });

  it("returns nothing for a page without matching links or a bad page address", () => {
    expect(candidateLinks(pages.PLAIN_HTML, BASE)).toEqual([]);
    expect(candidateLinks(pages.CANDIDATES_HTML, "http://restaurant.example/")).toEqual([]);
  });

  it("looks at the first 200 links only", () => {
    const filler = `<a href="/menu">Menu</a>`.repeat(200);

    expect(candidateLinks(`<a href="/reservieren">Tisch</a>${filler}`, BASE)).toEqual(["https://restaurant.example/reservieren"]);
    expect(candidateLinks(`${filler}<a href="/reservieren">Tisch</a>`, BASE)).toEqual([]);
  });

  it("does not read the text of the next link as its own", () => {
    const html = `<a href="/menu"></A><a href="/kontakt">Reservation</a>`;

    expect(candidateLinks(html, BASE)).toEqual(["https://restaurant.example/kontakt"]);
  });

  it("stays fast on a huge page of links that are never closed", () => {
    const html = `<a href="/reservieren-xx">Tisch `.repeat(100_000);
    const started = performance.now();

    const links = candidateLinks(html, BASE);
    const contact = detectProvider(html.replaceAll('href="/reservieren-xx">Tisch', 'href="mailto:someone@other.example">Mail'), BASE);

    expect(performance.now() - started).toBeLessThan(700);
    expect(links).toEqual(["https://restaurant.example/reservieren-xx"]);
    expect(contact).toEqual(NOTHING);
  });

  it("copes with a link that is never closed", () => {
    expect(candidateLinks(`<a href="/reservieren">Tisch`, BASE)).toEqual(["https://restaurant.example/reservieren"]);
  });
});
