import { Mail } from "lucide-react";
import { NEWSLETTER_FORM } from "@/lib/siteMenu";

const { fields } = NEWSLETTER_FORM;
const inputClass =
  "min-h-11 w-full rounded-control border border-line bg-paper px-3.5 text-base text-ink placeholder:text-muted focus:border-red focus:outline-none focus:ring-2 focus:ring-red/20";
const labelClass = "mb-1.5 block text-sm font-semibold text-ink";

interface NewsletterFormProps {
  /** Keeps field ids unique when a page shows more than one copy. */
  idPrefix?: string;
  submitLabel?: string;
  /** Hides the intro when the surrounding section already explains the form. */
  showIntro?: boolean;
}

/**
 * The Mailchimp sign-up in our own style, with exactly the fields and required rules of
 * Mailchimp's form for this list. Used for the newsletter and the personal plan inquiry.
 * The browser checks the fields, then posts everything straight to Mailchimp, which opens
 * its confirmation page in a new tab so this page stays open.
 */
export function NewsletterForm({ idPrefix = "newsletter", submitLabel = "Send me Zurich outing ideas", showIntro = true }: NewsletterFormProps) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <form action={NEWSLETTER_FORM.action} method="post" target="_blank" className="space-y-4">
      {Object.entries(NEWSLETTER_FORM.hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {showIntro && (
        <>
          <p className="font-semibold text-ink">What&rsquo;s your kind of day out in Zurich?</p>
          <p>Tell us whether budget or time comes first, and we&rsquo;ll send you Zurich outing ideas that fit. Add your birthday if you like, and on the day we&rsquo;ll email you a Zurich plan made for you. No spam, and you can unsubscribe any time.</p>
        </>
      )}

      <div>
        <label htmlFor={id("email")} className={labelClass}>
          Email
        </label>
        <input id={id("email")} name={fields.email} type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
      </div>

      <div>
        <label htmlFor={id("first-name")} className={labelClass}>
          First name
        </label>
        <input id={id("first-name")} name={fields.firstName} type="text" required autoComplete="given-name" className={inputClass} />
      </div>

      <div>
        <label htmlFor={id("hurdle")} className={labelClass}>
          What usually makes it harder to plan an outing?
        </label>
        <select id={id("hurdle")} name={fields.hurdle} required defaultValue="" className={inputClass}>
          <option value="" disabled>
            Select an option
          </option>
          {NEWSLETTER_FORM.hurdleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className={labelClass}>Birthday (optional)</legend>
        <div className="flex gap-3">
          <div className="w-24">
            <label htmlFor={id("birthday-month")} className="mb-1 block text-xs text-muted">
              Month
            </label>
            <input id={id("birthday-month")} name={fields.birthdayMonth} inputMode="numeric" pattern="(0?[1-9]|1[0-2])" maxLength={2} placeholder="MM" className={`${inputClass} tabular-nums`} />
          </div>
          <div className="w-24">
            <label htmlFor={id("birthday-day")} className="mb-1 block text-xs text-muted">
              Day
            </label>
            <input id={id("birthday-day")} name={fields.birthdayDay} inputMode="numeric" pattern="(0?[1-9]|[12][0-9]|3[01])" maxLength={2} placeholder="DD" className={`${inputClass} tabular-nums`} />
          </div>
        </div>
      </fieldset>

      {/* Mailchimp's bot trap, out of sight and out of the tab order. */}
      <div aria-hidden="true" className="absolute -left-[5000px]">
        {NEWSLETTER_FORM.honeypots.map((name) => (
          <input key={name} type="text" name={name} tabIndex={-1} defaultValue="" autoComplete="off" />
        ))}
      </div>

      <button
        type="submit"
        className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-red px-5 text-base font-semibold text-white transition-colors hover:bg-red-dark"
      >
        <Mail size={17} strokeWidth={1.5} aria-hidden="true" /> {submitLabel}
      </button>
      <p className="text-sm text-muted">Everything you enter goes straight to our Mailchimp list. Mailchimp opens in a new tab to confirm your sign-up.</p>
    </form>
  );
}
