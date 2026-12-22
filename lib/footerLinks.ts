export interface FooterLink {
  href: string;
  label: string;
}

/** Links in the site footer. */
export function footerLinks(): FooterLink[] {
  return [
    { href: "/about#how", label: "How it works" },
    { href: "/results", label: "Agent evaluation" },
    { href: "/privacy", label: "Privacy" },
  ];
}
