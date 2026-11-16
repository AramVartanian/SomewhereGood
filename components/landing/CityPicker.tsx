"use client";

import { Check, MapPin } from "lucide-react";
import { CITIES, cityById, type City, type CityId } from "@/lib/plan/cities";
import { SelectField } from "./SelectField";
import { LABEL, tileClass } from "./styles";

interface CityPickerProps {
  value: CityId;
  onChange: (id: CityId) => void;
}

const GROUPS: City["group"][] = ["Switzerland", "City trips"];

/** City chip: a fixed list of cities instead of free text, as a grid under two group labels. */
export function CityPicker({ value, onChange }: CityPickerProps) {
  const name = cityById(value).name;
  return (
    <SelectField icon={MapPin} text={name} filled={false} ariaLabel={`City: ${name}`} panelLabel="City">
      {(close) => (
        <div role="group" aria-label="Choose a city" className="flex flex-col gap-3 sm:max-h-52 sm:overflow-y-auto sm:px-1 sm:py-1">
          {GROUPS.map((group) => (
            <div key={group} role="group" aria-label={group}>
              <p className={`${LABEL} pb-1.5`}>{group}</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {CITIES.filter((c) => c.group === group).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={c.id === value}
                    onClick={() => {
                      onChange(c.id);
                      close();
                    }}
                    className={`${tileClass(c.id === value)} justify-between`}
                  >
                    <span className="truncate">{c.name}</span>
                    {c.id === value && <Check size={16} strokeWidth={1.5} className="flex-none" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </SelectField>
  );
}
