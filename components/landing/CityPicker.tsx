"use client";

import { Check, MapPin } from "lucide-react";
import { CITIES, cityById, type City, type CityId } from "@/lib/plan/cities";
import { SelectField } from "./SelectField";

interface CityPickerProps {
  value: CityId;
  onChange: (id: CityId) => void;
  className?: string;
}

const GROUPS: City["group"][] = ["Switzerland", "City trips"];

/** Where field: a fixed list of cities instead of free text. */
export function CityPicker({ value, onChange, className }: CityPickerProps) {
  const name = cityById(value).name;
  return (
    <SelectField label="Where" icon={MapPin} value={name} placeholder="Choose a city" ariaLabel={`City: ${name}`} panelLabel="City" className={className}>
      {(close) => (
        <div role="listbox" aria-label="Choose a city" className="max-h-80 overflow-y-auto">
          {GROUPS.map((group) => (
            <div key={group} role="group" aria-label={group}>
              <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-muted">{group}</p>
              {CITIES.filter((c) => c.group === group).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={c.id === value}
                  onClick={() => {
                    onChange(c.id);
                    close();
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl px-2.5 py-2 text-left text-sm font-medium transition-colors ${
                    c.id === value ? "bg-red-soft text-red" : "text-ink hover:bg-cream"
                  }`}
                >
                  {c.name}
                  {c.id === value && <Check size={16} strokeWidth={1.5} aria-hidden="true" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </SelectField>
  );
}
