"use client";

import type { Option } from "@/lib/plan/options";

interface PillSelectProps<V extends string> {
  label: string;
  placeholder: string;
  options: Option<V>[];
  value: V | null;
  onChange: (value: V | null) => void;
}

/** Native select styled as a pill: accessible and good on mobile. */
export function PillSelect<V extends string>({ label, placeholder, options, value, onChange }: PillSelectProps<V>) {
  const isSet = value !== null;
  return (
    <label className="relative inline-flex">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : (e.target.value as V))}
        className={`appearance-none rounded-full border bg-paper py-2 pl-3.5 pr-8 text-sm transition-colors focus:border-red focus:outline-none ${
          isSet ? "border-red text-red" : "border-line text-ink"
        }`}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {label}: {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-red" width="10" height="6" viewBox="0 0 10 6">
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
    </label>
  );
}

interface SizeSelectProps {
  value: number | null;
  onChange: (value: number | null) => void;
}

const SIZES = Array.from({ length: 12 }, (_, i) => i + 1);

export function SizeSelect({ value, onChange }: SizeSelectProps) {
  return (
    <label className="relative inline-flex">
      <span className="sr-only">How many people</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={`appearance-none rounded-full border bg-paper py-2 pl-3.5 pr-8 text-sm focus:border-red focus:outline-none ${
          value ? "border-red text-red" : "border-line text-ink"
        }`}
      >
        <option value="">How many</option>
        {SIZES.map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? "person" : "people"}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-red" width="10" height="6" viewBox="0 0 10 6">
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
    </label>
  );
}
