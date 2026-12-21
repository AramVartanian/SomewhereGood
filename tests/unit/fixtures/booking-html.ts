/** Small invented pages, shaped like the embeds real restaurant sites use. No real restaurant keys. */

export const ALENO_KEY = "eyJrIjoiZXhhbXBsZS1rZXkifQ=="; // gitleaks:allow (decodes to {"k":"example-key"})
export const FORATABLE_ID = "0123456789abcdef0123456789abcdef";

export const ALENO_LINK_HTML = `
<html><body>
  <nav><a href="/menu">Menu</a></nav>
  <a class="btn" href="https://mytools.aleno.me/reservations/v2.0/reservations.html?k=${encodeURIComponent(ALENO_KEY)}&amp;locale=de&amp;utm_source=site&amp;firstName=Ada">Tisch reservieren</a>
  <script src="https://mytools.aleno.me/reservations/v2.0/reservations.js"></script>
</body></html>`;

export const ALENO_SCRIPT_ONLY_HTML = `
<html><head>
  <SCRIPT SRC='https://mytools.aleno.me/reservations/v2.0/reservations.js' async></SCRIPT>
</head><body><p>Welcome</p></body></html>`;

export const ALENO_IFRAME_MESSY_HTML = `
<HTML><BODY>
  <IFRAME  SRC = 'https://mytools.aleno.me/reservations/v2.0/reservations.html?k=${encodeURIComponent(ALENO_KEY)}&#38;locale=en-GB'  WIDTH=100% ></IFRAME>
</BODY></HTML>`;

/** An old foratable button left in a comment while the live page uses aleno. */
export const COMMENTED_FORATABLE_WITH_ALENO_HTML = `
<html><body>
  <!-- <a href="https://foratable.com/reserve/restaurant/${FORATABLE_ID}/">Reservieren</a> -->
  <a href="https://mytools.aleno.me/reservations/v2.0/reservations.html?k=${encodeURIComponent(ALENO_KEY)}">Reservieren</a>
</body></html>`;

export const COMMENTED_ONLY_HTML = `
<html><body>
  <!--
    <a href="https://foratable.com/reserve/restaurant/${FORATABLE_ID}/">Reservieren</a>
  -->
  <p>Come by any time.</p>
</body></html>`;

export const FORATABLE_RESERVE_HTML = `
<html><body>
  <a href='https://foratable.com/reserve/restaurant/${FORATABLE_ID}/?lang=de'>Reservieren</a>
</body></html>`;

export const FORATABLE_BOOK_HTML = `<a href="https://www.foratable.com/book/restaurant/${FORATABLE_ID}">Book</a>`;

export const FORATABLE_GUEST_HTML = `<a href="https://guest.foratable.com/restaurants/${FORATABLE_ID}">Book</a>`;

export const FORATABLE_ATTRIBUTE_HTML = `
<button type="button" DATA-LUNCHGATE-MODAL-URL="https://foratable.com/reserve/restaurant/${FORATABLE_ID}/">Tisch buchen</button>
<script src="https://static.foratable.com/iframeContainers.js"></script>`;

export const FORATABLE_SCRIPT_ONLY_HTML = `<script src="//static.foratable.com/iframeContainers.js"></script>`;

export const GUESTPLAN_HTML = `<a href="https://zum-beispiel.guestplan.io/">Reserve</a>`;

export const THEFORK_WIDGET_HTML = `<iframe src="https://widget.thefork.com/123456-abc"></iframe>`;

export const THEFORK_LINK_HTML = `<a href="https://www.thefork.ch/restaurant/beispiel-r12345">TheFork</a>`;

export const OPENTABLE_LOADER_HTML = `
<script type="text/javascript" src="//www.opentable.de/widget/reservation/loader?rid=987654&amp;type=standard&amp;theme=tall"></script>`;

export const OPENTABLE_LINK_HTML = `<a href="https://www.opentable.com/r/example-place-zurich">OpenTable</a>`;

export const OPENTABLE_RESTREF_HTML = `<a href="https://www.opentable.co.uk/restref/client/?rid=4321&amp;restref=4321">Book</a>`;

export const SEVERAL_PROVIDERS_HTML = `
<a href="https://www.opentable.com/r/example-place-zurich">OpenTable</a>
<a href="https://zum-beispiel.guestplan.io/">Guestplan</a>
<a href="https://foratable.com/reserve/restaurant/${FORATABLE_ID}/">foratable</a>`;

export const INLINE_SCRIPT_HTML = `
<script>window.config = {"bookingUrl":"https:\\/\\/foratable.com\\/reserve\\/restaurant\\/${FORATABLE_ID}\\/"};</script>`;

export const CONTACT_HTML = `
<footer>
  <a href="mailto:hello@restaurant.example?subject=Table">Write to us</a>
  <a href="tel:+41 44 000 00 00">Call us</a>
</footer>`;

export const MAIL_ONLY_HTML = `<a HREF='MAILTO:hello@restaurant.example'>Mail</a>`;

/** Look-alike hosts and unsafe schemes that must never be returned. */
export const HOSTILE_HTML = `
<a href="https://mytools.aleno.me.evil.example/reservations/v2.0/reservations.html?k=${encodeURIComponent(ALENO_KEY)}">Reserve</a>
<a href="https://evil.example/?next=https://foratable.com/reserve/restaurant/${FORATABLE_ID}/x">Reserve</a>
<a href="http://foratable.com/reserve/restaurant/${FORATABLE_ID}/">Reserve</a>
<a href="https://notguestplan.io/">Reserve</a>
<a href="https://www.guestplan.io/">Reserve</a>
<a href="javascript:alert(1)">Reserve</a>
<a href="https://user:pw@zum-beispiel.guestplan.io/">Reserve</a>`;

export const CANDIDATES_HTML = `
<nav>
  <a href="/">Home</a>
  <a href="/menu.pdf">Table menu</a>
  <a href="/kontakt">Kontakt</a>
  <a href="/en/book-a-table">Visit us</a>
  <a href='/reservation?x=1&amp;y=2'>Tisch <span>reservieren</span></a>
  <a href="/reservation?x=1&amp;y=2">Reservieren</a>
  <a href="https://other.example/reservation">Reservation elsewhere</a>
  <a href="#reservation">Jump</a>
  <a href="/tisch">Tisch</a>
</nav>`;

export const PLAIN_HTML = `<html><body><h1>Hello</h1><a href="/about">About</a></body></html>`;

/** Unbalanced quotes and stray brackets must not break or stall the reader. */
export const BROKEN_MARKUP_HTML = `
<a title="unclosed href=x>< <<a <a href = https://zum-beispiel.guestplan.io/ >Reserve</a>
<div data-x='> still inside'><a href="https://zum-beispiel.guestplan.io/book">x</a></div>`;
