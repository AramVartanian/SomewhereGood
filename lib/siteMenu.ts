export type MenuIcon = "plans" | "places";

export interface MenuItem {
  label: string;
  href: string;
  icon?: MenuIcon;
}

export interface AboutSection {
  id: string;
  title: string;
}

/** Sections of the About page, in page order. The menu links to them by id. */
export const ABOUT_SECTIONS: readonly AboutSection[] = [
  { id: "what", title: "What it is" },
  { id: "how", title: "How it works" },
  { id: "who", title: "Who made it" },
  { id: "help", title: "Questions" },
];

const about = (id: string): string => `/about#${id}`;

/** The top-right menu: what is yours first, then what the site is. */
export const MENU_ITEMS: readonly MenuItem[] = [
  { label: "Your plans", href: "/plans", icon: "plans" },
  { label: "Your places", href: "/places", icon: "places" },
  { label: "How it works", href: about("how") },
  { label: "Agent evaluation", href: "/results" },
  { label: "Who made it", href: about("who") },
  { label: "Questions", href: about("help") },
];
