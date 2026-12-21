import { isImpressumComplete, LEGAL, type LegalDetails } from "@/lib/legal";

export interface FooterLink {
  href: string;
  label: string;
}

/** Links in the site footer. The Impressum only appears once its required fields are filled in. */
export function footerLinks(details: LegalDetails = LEGAL): FooterLink[] {
  const links: FooterLink[] = [
    { href: "/about#how", label: "How it works" },
    { href: "/results", label: "Agent evaluation" },
    { href: "/privacy", label: "Privacy" },
  ];
  if (isImpressumComplete(details)) links.push({ href: "/impressum", label: "Impressum" });
  return links;
}
