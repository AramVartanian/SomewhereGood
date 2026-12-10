"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { CircleAlert, Check, Clock, Mail, Wallet } from "lucide-react";
import { NEWSLETTER_FORM } from "@/lib/siteMenu";
import { EMAIL_MAX_LENGTH, NAME_MAX_LENGTH, NAME_PATTERN, cleanDigits, cleanEmail, cleanName } from "@/lib/newsletterInput";

const { fields } = NEWSLETTER_FORM;
const inputBase =
  "min-h-11 w-full rounded-control border bg-paper px-3.5 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2";
const inputOk = "border-line focus:border-red focus:ring-red/20";
const inputBad = "border-red bg-red-soft/40 focus:border-red focus:ring-red/25";
const labelClass = "mb-1.5 block text-sm font-semibold text-ink";
const HURDLE_ICONS: Record<string, typeof Wallet> = { "1": Wallet, "2": Clock };

type FieldKey = "email" | "firstName" | "hurdle" | "birthday";
type Errors = Partial<Record<FieldKey, string>>;

interface NewsletterFormProps {
  /** Keeps field ids unique when a page shows more than one copy. */
  idPrefix?: string;
  submitLabel?: string;
  /** Hides the intro when the surrounding section already explains the form. */
  showIntro?: boolean;
}

function inputOf(form: HTMLFormElement, name: string): HTMLInputElement | null {
  const field = form.elements.namedItem(name);
  return field instanceof HTMLInputElement ? field : null;
}

function cleanField(form: HTMLFormElement, name: string, clean: (value: string) => string): HTMLInputElement | null {
  const input = inputOf(form, name);
  if (input) input.value = clean(input.value);
  return input;
}

/** Cleans the typed fields, then returns our own message for each one that is still wrong. */
function checkForm(form: HTMLFormElement): Errors {
  const errors: Errors = {};
  const email = cleanField(form, fields.email, cleanEmail);
  const name = cleanField(form, fields.firstName, cleanName);
  const month = cleanField(form, fields.birthdayMonth, cleanDigits);
  const day = cleanField(form, fields.birthdayDay, cleanDigits);

  if (!email?.value) errors.email = "Please add your email so we know where to write.";
  else if (!email.checkValidity()) errors.email = "That email doesn't look quite right. Check for typos.";

  if (!name?.value) errors.firstName = "Please add your first name.";
  else if (!name.checkValidity()) errors.firstName = "Please use letters only.";

  if (!form.querySelector(`input[name="${fields.hurdle}"]:checked`)) errors.hurdle = "Pick the one that fits you best.";

  const hasMonth = Boolean(month?.value);
  const hasDay = Boolean(day?.value);
  if (hasMonth !== hasDay) errors.birthday = "Add both the month and the day, or leave both empty.";
  else if (!month?.checkValidity() || !day?.checkValidity()) errors.birthday = "Month goes from 1 to 12, day from 1 to 31.";

  return errors;
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-red-dark">
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 flex-none" />
      <span>{children}</span>
    </p>
  );
}

/**
 * The Mailchimp sign-up in our own style, with exactly the fields and required rules of
 * Mailchimp's form for this list. Used for the newsletter and the personal plan inquiry.
 * Our own messages replace the browser's pop-ups; once everything checks out, the browser
 * posts straight to Mailchimp, which opens its confirmation page in a new tab.
 */
export function NewsletterForm({ idPrefix = "newsletter", submitLabel = "Send me Zurich outing ideas", showIntro = true }: NewsletterFormProps) {
  const [errors, setErrors] = useState<Errors>({});
  const id = (name: string) => `${idPrefix}-${name}`;
  const errorId = (key: FieldKey) => id(`${key}-error`);
  const a11y = (key: FieldKey) => (errors[key] ? { "aria-invalid": true, "aria-describedby": errorId(key) } : {});
  const inputClass = (key: FieldKey) => `${inputBase} ${errors[key] ? inputBad : inputOk}`;
  const clear = (key: FieldKey) => () => {
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const found = checkForm(form);
    setErrors(found);
    if (Object.keys(found).length === 0) return;
    event.preventDefault();
    requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
  };

  return (
    <form action={NEWSLETTER_FORM.action} method="post" target="_blank" noValidate onSubmit={handleSubmit} className="space-y-4">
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
        <input
          id={id("email")}
          name={fields.email}
          type="email"
          required
          maxLength={EMAIL_MAX_LENGTH}
          autoComplete="email"
          placeholder="you@example.com"
          onInput={clear("email")}
          className={inputClass("email")}
          {...a11y("email")}
        />
        {errors.email && <FieldError id={errorId("email")}>{errors.email}</FieldError>}
      </div>

      <div>
        <label htmlFor={id("first-name")} className={labelClass}>
          First name
        </label>
        <input
          id={id("first-name")}
          name={fields.firstName}
          type="text"
          required
          maxLength={NAME_MAX_LENGTH}
          pattern={NAME_PATTERN}
          autoComplete="given-name"
          onInput={clear("firstName")}
          className={inputClass("firstName")}
          {...a11y("firstName")}
        />
        {errors.firstName && <FieldError id={errorId("firstName")}>{errors.firstName}</FieldError>}
      </div>

      <fieldset {...(errors.hurdle ? { "aria-describedby": errorId("hurdle") } : {})}>
        <legend className={labelClass}>What usually makes it harder to plan an outing?</legend>
        <div className="grid grid-cols-2 gap-3">
          {NEWSLETTER_FORM.hurdleOptions.map((option, index) => {
            const Icon = HURDLE_ICONS[option.value] ?? Wallet;
            return (
              <label
                key={option.value}
                className={`press relative flex min-h-12 cursor-pointer items-center gap-2.5 rounded-control border bg-paper px-3.5 text-base font-medium text-ink transition-colors hover:border-red/40 has-[:checked]:border-red has-[:checked]:bg-red-soft has-[:checked]:text-red-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red/30 ${errors.hurdle ? "border-red" : "border-line"}`}
              >
                <input
                  type="radio"
                  name={fields.hurdle}
                  value={option.value}
                  required={index === 0}
                  onChange={clear("hurdle")}
                  className="peer sr-only"
                  {...(errors.hurdle && index === 0 ? { "aria-invalid": true } : {})}
                />
                <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>{option.label}</span>
                <Check size={16} strokeWidth={2} aria-hidden="true" className="ml-auto opacity-0 peer-checked:opacity-100" />
              </label>
            );
          })}
        </div>
        {errors.hurdle && <FieldError id={errorId("hurdle")}>{errors.hurdle}</FieldError>}
      </fieldset>

      <fieldset {...(errors.birthday ? { "aria-describedby": errorId("birthday") } : {})}>
        <legend className={labelClass}>Birthday (optional)</legend>
        <div className="flex gap-3">
          <div className="w-24">
            <label htmlFor={id("birthday-month")} className="mb-1 block text-xs text-muted">
              Month
            </label>
            <input
              id={id("birthday-month")}
              name={fields.birthdayMonth}
              inputMode="numeric"
              pattern="(0?[1-9]|1[0-2])"
              maxLength={2}
              placeholder="MM"
              onInput={clear("birthday")}
              className={`${inputClass("birthday")} tabular-nums`}
              {...(errors.birthday ? { "aria-invalid": true } : {})}
            />
          </div>
          <div className="w-24">
            <label htmlFor={id("birthday-day")} className="mb-1 block text-xs text-muted">
              Day
            </label>
            <input
              id={id("birthday-day")}
              name={fields.birthdayDay}
              inputMode="numeric"
              pattern="(0?[1-9]|[12][0-9]|3[01])"
              maxLength={2}
              placeholder="DD"
              onInput={clear("birthday")}
              className={`${inputClass("birthday")} tabular-nums`}
            />
          </div>
        </div>
        {errors.birthday && <FieldError id={errorId("birthday")}>{errors.birthday}</FieldError>}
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
