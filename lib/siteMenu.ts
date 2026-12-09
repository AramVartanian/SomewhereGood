/**
 * The team's Mailchimp list. Our own form posts straight to it with the same fields as
 * Mailchimp's own sign-up form for this list (the list ids as hidden fields, the email as
 * MERGE0), so no key is needed and the address never passes through our server. Mailchimp
 * then opens its confirmation page in a new tab.
 */
export const NEWSLETTER_FORM = {
  action: "https://app.us17.list-manage.com/subscribe/post",
  hidden: { u: "f1a473937afcbbe955a92b6dd", id: "5e705a1ac2", mc_signupsource: "hosted" },
  emailField: "MERGE0",
  /** Mailchimp's bot traps: hidden fields people never fill in. */
  honeypots: ["b_name", "b_email"],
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
