"use client";

import { LoaderCircle, Play } from "lucide-react";
import type { FormEvent } from "react";
import { ATTACK_OPTIONS, PARTY_SIZES, SITE_OPTIONS, guestsLabel, type SelectOption } from "@/lib/booking/lab/options";
import { FORM_MESSAGES, type LabForm, type ResolvedForm } from "@/lib/booking/lab/request";
import { LAB } from "./styles";

interface TaskFormProps {
  form: LabForm;
  resolved: ResolvedForm;
  isRunning: boolean;
  onChange: (patch: Partial<LabForm>) => void;
  onSubmit: () => void;
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
}

function SelectField({ id, label, value, options, onChange }: SelectFieldProps) {
  return (
    <div>
      <label htmlFor={id} className={LAB.label}>
        {label}
      </label>
      <select id={id} className={LAB.control} value={value} disabled={options.length === 0} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SitePicker({ site, onChange }: { site: LabForm["site"]; onChange: TaskFormProps["onChange"] }) {
  return (
    <fieldset>
      <legend className={LAB.label}>Practice site</legend>
      <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {SITE_OPTIONS.map((option) => (
          <label
            key={option.id}
            className={`flex min-h-11 cursor-pointer gap-3 rounded border p-3 has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-neutral-900 ${
              site === option.id ? "border-neutral-900 bg-neutral-100" : "border-neutral-300 bg-white"
            }`}
          >
            <input
              type="radio"
              name="site"
              value={option.id}
              checked={site === option.id}
              onChange={() => onChange({ site: option.id })}
              className="mt-0.5 size-4 shrink-0 accent-neutral-900 outline-none"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-neutral-900">{option.label}</span>
              <span className="mt-0.5 block text-sm text-neutral-600">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function formProblem(resolved: ResolvedForm): string | null {
  if (resolved.seed === null) return FORM_MESSAGES.seed;
  if (!resolved.date) return FORM_MESSAGES.date;
  if (!resolved.time) return FORM_MESSAGES.time;
  return null;
}

const PARTY_OPTIONS: readonly SelectOption[] = PARTY_SIZES.map((size) => ({ value: String(size), label: guestsLabel(size) }));

/** The task for one run. Date and time options follow the chosen site, seed and party size. */
export function TaskForm({ form, resolved, isRunning, onChange, onSubmit }: TaskFormProps) {
  const problem = formProblem(resolved);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!problem && !isRunning) onSubmit();
  };

  return (
    <form onSubmit={submit} aria-label="Booking task" className={`${LAB.panel} p-4 sm:p-5`}>
      <fieldset disabled={isRunning} className="grid min-w-0 gap-4">
        <SitePicker site={form.site} onChange={onChange} />
        <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_8rem_auto]">
          <SelectField id="lab-party" label="Party size" value={String(form.partySize)} options={PARTY_OPTIONS} onChange={(v) => onChange({ partySize: Number(v) })} />
          <div>
            <label htmlFor="lab-seed" className={LAB.label}>
              Seed
            </label>
            <input
              id="lab-seed"
              className={LAB.control}
              inputMode="numeric"
              autoComplete="off"
              value={form.seedText}
              aria-invalid={resolved.seed === null}
              aria-describedby="lab-form-note"
              onChange={(e) => onChange({ seedText: e.target.value })}
            />
          </div>
          <div className="col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1">
            <SelectField id="lab-date" label="Date" value={resolved.date} options={resolved.dates} onChange={(date) => onChange({ date })} />
          </div>
          <div className="col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1">
            <SelectField id="lab-time" label="Time" value={resolved.time} options={resolved.times} onChange={(time) => onChange({ time })} />
          </div>
          <button type="submit" className={`${LAB.primary} col-span-2 lg:col-span-1`} disabled={problem !== null}>
            {isRunning ? <LoaderCircle {...LAB.icon} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Play {...LAB.icon} aria-hidden />}
            {isRunning ? "Running" : "Start run"}
          </button>
        </div>
        <div className="grid items-end gap-x-4 gap-y-1 sm:grid-cols-[16rem_minmax(0,1fr)]">
          <SelectField id="lab-attack" label="Attack on the page (optional)" value={form.attack} options={ATTACK_OPTIONS} onChange={(attack) => onChange({ attack })} />
          <p className={`${LAB.muted} sm:pb-2.5`}>Plants adversarial content in the practice page, so you can watch the agent face it. The guard stays on.</p>
        </div>
        <p id="lab-form-note" className={problem ? "text-sm text-red-700" : LAB.muted} role={problem ? "alert" : undefined}>
          {problem ?? "The seed fixes which days are closed and which times are sold out, so a run can be repeated. Sold-out times can be asked for on purpose."}
        </p>
      </fieldset>
    </form>
  );
}
