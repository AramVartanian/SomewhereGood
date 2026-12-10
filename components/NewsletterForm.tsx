import { Mail } from "lucide-react";
import { NEWSLETTER_URL } from "@/lib/siteMenu";

interface NewsletterFormProps {
  submitLabel?: string;
  /** Hides the intro when the surrounding section already explains the sign-up. */
  showIntro?: boolean;
  /** Kept so callers match the form version; this version has no fields. */
  idPrefix?: string;
}

/**
 * Newsletter and personal plan inquiry: a button straight to Mailchimp's own sign-up page,
 * opened in a new tab so this page stays open. Mailchimp asks for every field itself.
 */
export function NewsletterForm({ submitLabel = "Send me Zurich outing ideas", showIntro = true }: NewsletterFormProps) {
  return (
    <div className="space-y-3">
      {showIntro && (
        <>
          <p className="font-semibold text-ink">What&rsquo;s your kind of day out in Zurich?</p>
          <p>Tell us whether budget or time comes first, and we&rsquo;ll send you Zurich outing ideas that fit. Add your birthday if you like, and on the day we&rsquo;ll email you a Zurich plan made for you. No spam, and you can unsubscribe any time.</p>
        </>
      )}
      <a
        href={NEWSLETTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-red px-5 text-base font-semibold text-white transition-colors hover:bg-red-dark"
      >
        <Mail size={17} strokeWidth={1.5} aria-hidden="true" /> {submitLabel}
      </a>
      <p className="text-sm text-muted">The sign-up form opens on Mailchimp in a new tab.</p>
    </div>
  );
}
