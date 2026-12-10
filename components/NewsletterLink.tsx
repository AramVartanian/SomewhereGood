import { Mail } from "lucide-react";
import { NEWSLETTER_URL } from "@/lib/siteMenu";

/** Newsletter sign-up: a button to Mailchimp's own sign-up page, opened in a new tab so this page stays open. */
export function NewsletterLink() {
  return (
    <div className="space-y-3">
      <p>New places and good days out in Zurich, now and then. No spam, and you can unsubscribe any time.</p>
      <a
        href={NEWSLETTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-red px-5 text-base font-semibold text-white transition-colors hover:bg-red-dark"
      >
        <Mail size={17} strokeWidth={1.5} aria-hidden="true" /> Subscribe
      </a>
      <p className="text-sm text-muted">The sign-up form opens on Mailchimp in a new tab.</p>
    </div>
  );
}
