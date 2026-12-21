"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Search } from "lucide-react";
import {
  CITIES,
  DEFAULT_CITY,
  MAX_CITY_LENGTH,
  MIN_CITY_LENGTH,
  cleanCityText,
  isKnownCity,
  knownCityOption,
  locationName,
  mergeCityOptions,
  searchKnownCities,
  stripCityText,
  toLocation,
  type CityOption,
} from "@/lib/plan/cities";
import { useCitySuggestions } from "./useCitySuggestions";

/** One flat list: the default city first, then the rest from A to Z. Also the order the arrow keys follow. */
const OFFERED: CityOption[] = [...CITIES]
  .sort((a, b) => Number(b.id === DEFAULT_CITY) - Number(a.id === DEFAULT_CITY) || a.name.localeCompare(b.name))
  .map(knownCityOption);

interface RowProps {
  id: string;
  option: CityOption;
  isChosen: boolean;
  isActive: boolean;
  showDetail?: boolean;
  onChoose: (location: string) => void;
}

function Row({ id, option, isChosen, isActive, showDetail = false, onChoose }: RowProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={isChosen}
      // Keeps focus, and the phone keyboard, where it is until the tap counts.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => onChoose(option.location)}
      className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 text-sm font-medium hover:bg-red-soft ${isActive ? "bg-red-soft" : ""} ${isChosen ? "text-red" : "text-ink"}`}
    >
      <span className="min-w-0 truncate">
        {option.name}
        {showDetail && option.detail && <span className="ml-2 font-normal text-muted">{option.detail}</span>}
      </span>
      {isChosen && <Check size={15} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />}
    </div>
  );
}

/** What to say while a search has nothing to show. */
function emptyMessage(text: string, isLoading: boolean): string {
  if (isLoading) return "Searching";
  return text.trim().length < MIN_CITY_LENGTH ? "Type one more letter" : "No city with that name. Check the spelling.";
}

interface CityChooserProps {
  id: string;
  value: string;
  onChoose: (location: string) => void;
}

/** All offered cities to tap, with a search on top that suggests any other city. */
export function CityChooser({ id, value, onChoose }: CityChooserProps) {
  const listId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  // The highlighted city itself, not its row, so late suggestions cannot put another city under it.
  const [active, setActive] = useState<string | null>(null);
  const { cities: suggested, isLoading, hasFailed } = useCitySuggestions(text);

  useEffect(() => {
    // With a mouse the search is ready to type in; on a phone the keyboard would hide the cities.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  }, []);

  const isSearching = text.trim().length > 0;
  const found = mergeCityOptions(searchKnownCities(text), suggested);
  const typedName = cleanCityText(text);
  // When the lookup is down, the typed name itself is the choice; the planner still checks it with Google.
  const typed: CityOption[] = hasFailed && found.length === 0 && typedName ? [{ location: toLocation(typedName), name: `Use "${typedName}"`, detail: "" }] : [];
  const options = isSearching ? [...found, ...typed] : OFFERED;
  const movedTo = options.findIndex((option) => option.location === active);
  const firstMatch = isSearching && options.length > 0 ? 0 : null;
  const activeIndex = movedTo >= 0 ? movedTo : firstMatch;
  const rowId = (index: number) => `${listId}-${index}`;

  const move = (step: 1 | -1) => {
    if (options.length === 0) return;
    const from = activeIndex ?? (step === 1 ? -1 : 0);
    const next = (from + step + options.length) % options.length;
    setActive(options[next].location);
    document.getElementById(rowId(next))?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex !== null) onChoose(options[activeIndex].location);
    }
  };

  const row = (option: CityOption, index: number, showDetail: boolean) => (
    <Row
      key={option.location}
      id={rowId(index)}
      option={option}
      isChosen={option.location === value}
      isActive={index === activeIndex}
      showDetail={showDetail}
      onChoose={onChoose}
    />
  );

  const isEmpty = isSearching && options.length === 0;
  const message = emptyMessage(text, isLoading);
  const count = `${options.length} ${options.length === 1 ? "city" : "cities"}`;

  return (
    <div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label="Choose a city"
      // A sheet from the bottom on a phone, a window in the middle on larger screens: it never covers half of the page behind it.
      className="animate-popover fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-card bg-paper p-3 pb-[max(12px,env(safe-area-inset-bottom))] text-left shadow-[var(--shadow-pop)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-[12vh] sm:max-h-[76vh] sm:w-[min(560px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:rounded-card sm:p-4"
    >
      <p className="px-1 pb-3 text-base font-semibold text-ink">Choose a city</p>
      <label className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-cream px-3 transition-colors focus-within:border-red">
        <Search size={16} strokeWidth={1.5} className="shrink-0 text-muted" aria-hidden="true" />
        <span className="sr-only">Search any city</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex !== null ? rowId(activeIndex) : undefined}
          value={text}
          onChange={(e) => {
            setText(stripCityText(e.target.value));
            setActive(null);
          }}
          onKeyDown={onKeyDown}
          maxLength={MAX_CITY_LENGTH}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="Search any city"
          className="min-h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm"
        />
      </label>

      <div id={listId} role="listbox" aria-label="Cities" className="mt-1.5 min-h-0 flex-1 overflow-y-auto">
        {isSearching ? (
          options.map((option, index) => row(option, index, true))
        ) : (
          <>
            {!isKnownCity(value) && <p className="px-2.5 pb-1 pt-2 text-sm text-red">Chosen: {locationName(value)}</p>}
            <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-muted">Popular cities</p>
            <div className="grid grid-cols-2 gap-x-2 sm:grid-cols-3">{OFFERED.map((option, index) => row(option, index, false))}</div>
          </>
        )}
      </div>
      <p role="status" className={isEmpty ? "px-2.5 py-3 text-sm text-muted" : "sr-only"}>
        {isEmpty ? message : isSearching && !isLoading ? count : null}
      </p>
      {isSearching && suggested.length > 0 && (
        <p className="px-2.5 pb-1 pt-2 text-xs text-muted">
          Suggestions from <span translate="no">Google Maps</span>
        </p>
      )}
    </div>
  );
}
