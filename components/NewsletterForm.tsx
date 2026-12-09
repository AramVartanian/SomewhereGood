import { Mail } from "lucide-react";
import { NEWSLETTER_FORM } from "@/lib/siteMenu";

/**
 * Newsletter sign-up in our own style. The browser checks the address, then posts it
 * straight to Mailchimp, which opens its confirmation page in a new tab so this page stays open.
 */
export function NewsletterForm() {
  return (
    <form action={NEWSLETTER_FORM.action} method="post" target="_blank" className="space-y-3">
      {Object.entries(NEWSLETTER_FORM.hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p>New places and good days out in Zurich, now and then. No spam, and you can unsubscribe any time.</p>
      <label htmlFor="newsletter-email" className="block text-sm font-semibold text-ink">
        Email
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="newsletter-email"
          name={NEWSLETTER_FORM.emailField}
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className="min-h-11 flex-1 rounded-control border border-line bg-paper px-3.5 text-base text-ink placeholder:text-muted focus:border-red focus:outline-none focus:ring-2 focus:ring-red/20"
        />
        <button
          type="submit"
          className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-red px-5 text-base font-semibold text-white transition-colors hover:bg-red-dark"
        >
          <Mail size={17} strokeWidth={1.5} aria-hidden="true" /> Subscribe
        </button>
      </div>
      {/* Mailchimp's bot trap, out of sight and out of the tab order. */}
      <div aria-hidden="true" className="absolute -left-[5000px]">
        {NEWSLETTER_FORM.honeypots.map((name) => (
          <input key={name} type="text" name={name} tabIndex={-1} defaultValue="" autoComplete="off" />
        ))}
      </div>
      <p className="text-sm text-muted">Mailchimp opens in a new tab to confirm your sign-up.</p>
    </form>
  );
}
