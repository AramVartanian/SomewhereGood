/** The team's Mailchimp sign-up form. Mailchimp hosts it, so no key or form of our own is needed. */
export const NEWSLETTER_URL = "https://app.us17.list-manage.com/subscribe?u=f1a473937afcbbe955a92b6dd&id=5e705a1ac2";

export type MenuIcon = "mail" | "help";

export interface MenuItem {
  label: string;
  href: string;
  /** Opens in a new tab: a page we do not host. */
  external: boolean;
  icon?: MenuIcon;
}

export interface AboutSection {
  id: string;
  title: string;
}

/** Sections of the About page, in page order. The menu links to each by id. */
export const ABOUT_SECTIONS: readonly AboutSection[] = [
  { id: "mission", title: "Our mission" },
  { id: "team", title: "Our team" },
  { id: "why", title: "Our why" },
  { id: "help", title: "Need help?" },
];

const about = (id: string): string => `/about#${id}`;

/** The top-right menu, in the order of the team's sketch. */
export const MENU_ITEMS: readonly MenuItem[] = [
  { label: "Our mission", href: about("mission"), external: false },
  { label: "Our team", href: about("team"), external: false },
  { label: "Our why", href: about("why"), external: false },
  { label: "Subscribe to our newsletter", href: NEWSLETTER_URL, external: true, icon: "mail" },
  { label: "Need help?", href: about("help"), external: false, icon: "help" },
];
