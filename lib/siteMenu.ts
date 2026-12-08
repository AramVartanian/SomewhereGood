/**
 * The team's Mailchimp list. Our own form posts straight to it, so no key is needed
 * and the address never passes through our server. Mailchimp then opens its own
 * confirmation page in a new tab.
 */
export const NEWSLETTER_FORM = {
  action: "https://app.us17.list-manage.com/subscribe/post?u=f1a473937afcbbe955a92b6dd&id=5e705a1ac2",
  /** Mailchimp's bot trap: a hidden field people never fill in. */
  honeypot: "b_f1a473937afcbbe955a92b6dd_5e705a1ac2",
} as const;

export type MenuIcon = "mail" | "help";

export interface MenuItem {
  label: string;
  href: string;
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
  { id: "newsletter", title: "Our newsletter" },
  { id: "help", title: "Need help?" },
];

const about = (id: string): string => `/about#${id}`;

/** The top-right menu, in the order of the team's sketch. */
export const MENU_ITEMS: readonly MenuItem[] = [
  { label: "Our mission", href: about("mission") },
  { label: "Our team", href: about("team") },
  { label: "Our why", href: about("why") },
  { label: "Subscribe to our newsletter", href: about("newsletter"), icon: "mail" },
  { label: "Need help?", href: about("help"), icon: "help" },
];
