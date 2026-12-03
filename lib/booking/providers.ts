import type { BookingDetection, BookingProvider } from "@/lib/booking/types";

/**
 * Recognises a restaurant's booking system from the HTML of its own website.
 * Pure: no network, no parser dependency. The page is untrusted, so a booking
 * address is only ever returned when its host is one of the provider's own.
 */

export const ALENO_HOST = "mytools.aleno.me";
export const FORATABLE_HOSTS: ReadonlySet<string> = new Set(["foratable.com", "www.foratable.com", "guest.foratable.com"]);

const ALENO_PAGE_PATH = /^\/reservations\/v[\d.]+\/reservations\.html$/;
const ALENO_SCRIPT_PATH = /^\/reservations\/v[\d.]+\/reservations\.js$/;
const ALENO_KEY = /^[A-Za-z0-9+/=_ -]{4,400}$/;
const ALENO_LOCALE = /^[A-Za-z]{2}(?:[-_][A-Za-z]{2})?$/;
const FORATABLE_SCRIPT_HOST = "static.foratable.com";
const FORATABLE_SCRIPT_PATH = "/iframeContainers.js";
const FORATABLE_PAGE_PATH = /^\/(?:reserve\/restaurant|book\/restaurant|restaurants)\/[0-9a-f]{8,64}(?:\/|$)/i;
const LUNCHGATE_ATTRIBUTES: ReadonlySet<string> = new Set(["data-lunchgate-modal-url", "data-lunchgate-inline-url"]);
const GUESTPLAN_HOST = /^([a-z0-9][a-z0-9-]*)\.guestplan\.io$/;
const GUESTPLAN_OWN_HOSTS: ReadonlySet<string> = new Set(["www", "app", "api", "cdn", "static", "docs", "help"]);
const THEFORK_WIDGET_HOST = "widget.thefork.com";
const THEFORK_HOST = /^(?:www\.)?thefork\.(?:ch|com)$/;
const OPENTABLE_HOST = /^(?:www\.)?opentable\.(com|ch|de|at|fr|it|es|nl|ie|ca|jp|co\.uk|com\.au|com\.mx)$/;
const OPENTABLE_RID = /^\d{1,12}$/;

const MAX_URL_LENGTH = 2_000;
const MAX_LINK_TEXT_LENGTH = 300;
const MAX_CANDIDATE_LINKS = 2;
/** How many links of a page are looked at for a reservation page or an email address. */
const MAX_ANCHORS = 200;
/** An email address counts as the restaurant's own when it or its link text reads like one of these. */
const OWN_MAILBOX = /reserv|book|tisch|table|info|kontakt|contact|hello|welcome|restaurant|mail@/i;
const SEVERAL_RECIPIENTS = /[,;]/;
const CLOSING_ANCHOR = /<\/a/i;
const PHONE = /^\+?[0-9][0-9 ()./-]{4,24}$/;
const EMAIL = /^[^\s@?&<>"']+@[^\s@?&<>"']+\.[a-z]{2,}$/i;
const STRONG_BOOKING_WORD = /reserv|tisch|buch/i;
const BOOKING_WORD = /reserv|tisch|buch|book|table/i;
const NOT_A_PAGE = /\.(?:pdf|jpe?g|png|gif|webp|svg|zip|docx?|ics)$/i;

const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi, (whole, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : Number.parseInt(hex ?? "", 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Removes comments the way a browser does: an unclosed comment swallows the rest of the page. */
function stripComments(html: string): string {
  const parts: string[] = [];
  let position = 0;
  for (;;) {
    const start = html.indexOf("<!--", position);
    if (start === -1) return parts.join("") + html.slice(position);
    parts.push(html.slice(position, start));
    const end = html.indexOf("-->", start + 4);
    if (end === -1) return parts.join("");
    position = end + 3;
  }
}

interface Tag {
  name: string;
  attributes: ReadonlyMap<string, string>;
  /** Index just after the tag. */
  end: number;
}

const TAG_NAME = /[a-zA-Z][^\s/>]*/y;
const BETWEEN_ATTRIBUTES = /[\s/]*/y;
const ATTRIBUTE_NAME = /[^\s=>/]+/y;
const EQUALS = /\s*=\s*/y;
const BARE_VALUE = /[^\s>]*/y;

function matchAt(pattern: RegExp, text: string, index: number): string | null {
  pattern.lastIndex = index;
  return pattern.exec(text)?.[0] ?? null;
}

/** Reads an attribute value starting at `index`; a missing closing quote runs to the end of the text. */
function readValue(html: string, index: number): { value: string; end: number } {
  const quote = html[index];
  if (quote !== '"' && quote !== "'") {
    const bare = matchAt(BARE_VALUE, html, index) ?? "";
    return { value: bare, end: index + bare.length };
  }
  const close = html.indexOf(quote, index + 1);
  if (close === -1) return { value: html.slice(index + 1), end: html.length };
  return { value: html.slice(index + 1, close), end: close + 1 };
}

/** Reads the opening tag at `start` (which holds "<"), or null when that is not a tag. Linear time. */
function readTag(html: string, start: number): Tag | null {
  const name = matchAt(TAG_NAME, html, start + 1);
  if (!name) return null;
  const attributes = new Map<string, string>();
  let index = start + 1 + name.length;
  while (index < html.length) {
    index += (matchAt(BETWEEN_ATTRIBUTES, html, index) ?? "").length;
    if (html[index] === ">") return { name: name.toLowerCase(), attributes, end: index + 1 };
    const attribute = matchAt(ATTRIBUTE_NAME, html, index);
    if (!attribute) {
      index += 1;
      continue;
    }
    index += attribute.length;
    const equals = matchAt(EQUALS, html, index);
    if (!equals) {
      attributes.set(attribute.toLowerCase(), "");
      continue;
    }
    const { value, end } = readValue(html, index + equals.length);
    if (!attributes.has(attribute.toLowerCase())) attributes.set(attribute.toLowerCase(), decodeEntities(value));
    index = end;
  }
  return { name: name.toLowerCase(), attributes, end: html.length };
}

function readTags(html: string): Tag[] {
  const tags: Tag[] = [];
  let position = html.indexOf("<");
  while (position !== -1) {
    const tag = readTag(html, position);
    if (tag) tags.push(tag);
    position = html.indexOf("<", tag ? tag.end : position + 1);
  }
  return tags;
}

interface Candidate {
  url: URL;
  /** The attribute the address came from; null for addresses found in page text or scripts. */
  attribute: string | null;
}

function toHttpsUrl(raw: string, base: URL): URL | null {
  const text = raw.trim();
  if (!text || text.length > MAX_URL_LENGTH || !URL.canParse(text, base)) return null;
  const url = new URL(text, base);
  return url.protocol === "https:" && !url.username && !url.password ? url : null;
}

function attributeCandidates(tags: readonly Tag[], base: URL): Candidate[] {
  return tags.flatMap((tag) =>
    [...tag.attributes].flatMap(([attribute, value]) => {
      const url = toHttpsUrl(value, base);
      return url ? [{ url, attribute }] : [];
    }),
  );
}

/** Absolute https addresses anywhere in the page, such as a widget setting in an inline script. */
function textCandidates(html: string, base: URL): Candidate[] {
  const text = html.replaceAll("\\/", "/");
  const found = text.match(/https:\/\/[^\s"'<>\\)]{1,2000}/g) ?? [];
  return found.flatMap((raw) => {
    const url = toHttpsUrl(decodeEntities(raw).replace(/[.,;:!?]+$/, ""), base);
    return url ? [{ url, attribute: null }] : [];
  });
}

/** A match with `url: null` means the system is present but the page shows no address for it. */
interface Match {
  url: string | null;
}

type Matcher = (candidate: Candidate) => Match | null;

function alenoUrl(key: string, locale: string | null): string {
  const url = new URL(`https://${ALENO_HOST}/reservations/v2.0/reservations.html`);
  url.searchParams.set("k", key);
  if (locale && ALENO_LOCALE.test(locale)) url.searchParams.set("locale", locale);
  return url.href;
}

const matchAleno: Matcher = ({ url }) => {
  if (url.hostname !== ALENO_HOST) return null;
  if (ALENO_SCRIPT_PATH.test(url.pathname)) return { url: null };
  if (!ALENO_PAGE_PATH.test(url.pathname)) return null;
  const key = url.searchParams.get("k");
  return key && ALENO_KEY.test(key) ? { url: alenoUrl(key, url.searchParams.get("locale")) } : null;
};

const matchForatable: Matcher = ({ url, attribute }) => {
  if (url.hostname === FORATABLE_SCRIPT_HOST && url.pathname === FORATABLE_SCRIPT_PATH) return { url: null };
  if (!FORATABLE_HOSTS.has(url.hostname)) return null;
  const isWidgetAttribute = attribute !== null && LUNCHGATE_ATTRIBUTES.has(attribute);
  return isWidgetAttribute || FORATABLE_PAGE_PATH.test(url.pathname) ? { url: withoutHash(url) } : null;
};

const matchGuestplan: Matcher = ({ url }) => {
  const slug = GUESTPLAN_HOST.exec(url.hostname)?.[1];
  return slug && !GUESTPLAN_OWN_HOSTS.has(slug) ? { url: withoutHash(url) } : null;
};

const matchTheFork: Matcher = ({ url }) => {
  if (url.hostname === THEFORK_WIDGET_HOST) return url.pathname.length > 1 ? { url: withoutHash(url) } : null;
  return THEFORK_HOST.test(url.hostname) && url.pathname.startsWith("/restaurant/") ? { url: withoutHash(url) } : null;
};

const matchOpenTable: Matcher = ({ url }) => {
  if (!OPENTABLE_HOST.test(url.hostname)) return null;
  if (url.pathname.startsWith("/r/") && url.pathname.length > 3) return { url: withoutHash(url) };
  const isLoader = url.pathname === "/widget/reservation/loader";
  const isClient = /^\/restref\/client\/?$/.test(url.pathname);
  const rid = url.searchParams.get("rid");
  if (!(isLoader || isClient) || !rid || !OPENTABLE_RID.test(rid)) return null;
  // The loader is a script, so point at the booking page for the same restaurant id.
  return { url: `https://${url.hostname}/restref/client/?rid=${rid}` };
};

/** Order of preference when a page shows more than one system. */
const MATCHERS: ReadonlyArray<readonly [BookingProvider, Matcher]> = [
  ["aleno", matchAleno],
  ["foratable", matchForatable],
  ["guestplan", matchGuestplan],
  ["thefork", matchTheFork],
  ["opentable", matchOpenTable],
];

const stripWww = (hostname: string): string => hostname.replace(/^www\./, "");

/** True when the host belongs to the booking system itself. */
export function isProviderHost(provider: BookingProvider, hostname: string): boolean {
  if (provider === "aleno") return hostname === ALENO_HOST;
  if (provider === "foratable") return FORATABLE_HOSTS.has(hostname);
  if (provider === "thefork") return hostname === THEFORK_WIDGET_HOST || THEFORK_HOST.test(hostname);
  if (provider === "opentable") return OPENTABLE_HOST.test(hostname);
  if (provider !== "guestplan") return false;
  const slug = GUESTPLAN_HOST.exec(hostname)?.[1];
  return slug !== undefined && !GUESTPLAN_OWN_HOSTS.has(slug);
}

/** The systems whose script alone can be found, which makes the restaurant's own page the booking address. */
const SCRIPT_ONLY_PROVIDERS: ReadonlySet<BookingProvider> = new Set<BookingProvider>(["aleno", "foratable"]);

/**
 * True when the address is the restaurant's own site and that is a valid place
 * for this system's widget. A leading "www." is ignored on both sides, since
 * sites commonly redirect between the two.
 */
export function isOwnSitePage(provider: BookingProvider, hostname: string, websiteUri: string | null): boolean {
  if (!SCRIPT_ONLY_PROVIDERS.has(provider) || !websiteUri || !URL.canParse(websiteUri)) return false;
  return stripWww(new URL(websiteUri).hostname) === stripWww(hostname);
}

function withoutHash(url: URL): string {
  const copy = new URL(url);
  copy.hash = "";
  return copy.href;
}

const hrefOf = (tag: Tag): string => (tag.attributes.get("href") ?? "").trim();

/** The text of a link, read from a short window after its tag so one page cannot make this slow. */
function linkText(html: string, tag: Tag): string {
  const window = html.slice(tag.end, tag.end + MAX_LINK_TEXT_LENGTH);
  const close = window.search(CLOSING_ANCHOR);
  return decodeEntities((close === -1 ? window : window.slice(0, close)).replace(/<[^>]*>/g, " "));
}

function phoneHref(tag: Tag): string | null {
  const number = /^tel:(.*)$/i.exec(hrefOf(tag))?.[1];
  if (number === undefined) return null;
  const plain = decodeURIComponentSafe(number).trim();
  return PHONE.test(plain) ? `tel:${plain.replace(/[^\d+]/g, "")}` : null;
}

/**
 * An email link counts only when it has one recipient and its address or text
 * suggests the restaurant itself or its reservations, not a web agency or a press contact.
 */
function mailHref(html: string, tag: Tag): string | null {
  const address = /^mailto:([^?]*)/i.exec(hrefOf(tag))?.[1];
  if (address === undefined) return null;
  const plain = decodeURIComponentSafe(address).trim();
  if (SEVERAL_RECIPIENTS.test(plain) || !EMAIL.test(plain)) return null;
  return OWN_MAILBOX.test(`${plain} ${linkText(html, tag)}`) ? `mailto:${plain}` : null;
}

/** The first phone link anywhere on the page, else the first email link that reads like the restaurant's own. */
function contactHref(html: string, tags: readonly Tag[]): string | null {
  const anchors = tags.filter((tag) => tag.name === "a");
  for (const tag of anchors) {
    const phone = phoneHref(tag);
    if (phone) return phone;
  }
  const mailLinks = anchors.filter((tag) => /^mailto:/i.test(hrefOf(tag))).slice(0, MAX_ANCHORS);
  for (const tag of mailLinks) {
    const mail = mailHref(html, tag);
    if (mail) return mail;
  }
  return null;
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function parseBase(baseUrl: string): URL | null {
  if (!URL.canParse(baseUrl)) return null;
  const url = new URL(baseUrl);
  if (url.protocol !== "https:" || url.username || url.password) return null;
  url.hash = "";
  return url;
}

const NOTHING: BookingDetection = { provider: "none", bookingUrl: null, contactHref: null };

/**
 * Which booking system the page uses. `bookingUrl` is always on the provider's
 * own host, except when only the provider's script was found: then it is the
 * page itself, where the visitor can open the widget.
 */
export function detectProvider(html: string, baseUrl: string): BookingDetection {
  const base = parseBase(baseUrl);
  if (!base) return NOTHING;
  const visible = stripComments(html);
  const tags = readTags(visible);
  const candidates = [...attributeCandidates(tags, base), ...textCandidates(visible, base)];
  for (const [provider, matcher] of MATCHERS) {
    const matches = candidates.flatMap((candidate) => matcher(candidate) ?? []);
    if (matches.length === 0) continue;
    const withAddress = matches.find((match) => match.url !== null);
    return { provider, bookingUrl: withAddress?.url ?? base.href, contactHref: null };
  }
  const contact = contactHref(visible, tags);
  return contact ? { provider: "contact", bookingUrl: null, contactHref: contact } : NOTHING;
}

/**
 * Up to two pages on the same site that look like the reservation page, for a
 * second look when the homepage shows no booking system. Only the first
 * MAX_ANCHORS links of the page are looked at.
 */
export function candidateLinks(html: string, baseUrl: string): string[] {
  const base = parseBase(baseUrl);
  if (!base) return [];
  const visible = stripComments(html);
  const scored = readTags(visible)
    .filter((tag) => tag.name === "a")
    .slice(0, MAX_ANCHORS)
    .flatMap((tag) => {
      const url = toHttpsUrl(tag.attributes.get("href") ?? "", base);
      if (!url || url.origin !== base.origin || NOT_A_PAGE.test(url.pathname)) return [];
      const href = withoutHash(url);
      if (href === base.href) return [];
      const words = `${linkText(visible, tag)}${url.pathname}`;
      if (!BOOKING_WORD.test(words)) return [];
      return [{ href, isStrong: STRONG_BOOKING_WORD.test(words) }];
    });
  const ordered = [...scored.filter((link) => link.isStrong), ...scored.filter((link) => !link.isStrong)];
  return [...new Set(ordered.map((link) => link.href))].slice(0, MAX_CANDIDATE_LINKS);
}
