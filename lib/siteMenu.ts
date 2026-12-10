/**
 * The team's Mailchimp list. Our own form posts straight to it with exactly the fields of
 * Mailchimp's own sign-up form for this list, so nothing gets dropped, no key is needed and
 * nothing passes through our server. Mailchimp then opens its confirmation page in a new tab.
 * If the list's form changes in Mailchimp, change these names to match.
 */
/** Mailchimp's own hosted sign-up page for our list. */
export const NEWSLETTER_URL = "https://app.us17.list-manage.com/subscribe?u=f1a473937afcbbe955a92b6dd&id=5e705a1ac2";

export const NEWSLETTER_FORM = {
  action: "https://app.us17.list-manage.com/subscribe/post",
  hidden: { u: "f1a473937afcbbe955a92b6dd", id: "5e705a1ac2", mc_signupsource: "hosted" },
  fields: {
    email: "MERGE0",
    firstName: "MERGE1",
    birthdayMonth: "MERGE5[month]",
    birthdayDay: "MERGE5[day]",
    hurdle: "group[15]",
  },
  /** "What usually makes it harder to plan an outing?" Required on Mailchimp's form, so there is no empty choice to send. */
  hurdleOptions: [
    { value: "1", label: "Budget" },
    { value: "2", label: "Time" },
  ],
  /** Mailchimp's bot traps: hidden fields people never fill in. */
  honeypots: ["b_name", "b_email", "b_comment"],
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
