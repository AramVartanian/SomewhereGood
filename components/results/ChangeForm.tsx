"use client";

import { useRef } from "react";
import { ArrowUp, Check, Loader2, Plus, Umbrella, X } from "lucide-react";
import { answerChoice, SUGGESTIONS, type Choice } from "@/lib/plan/choices";
import { offerRainSwitch, RAIN_SWITCH } from "@/lib/plan/rain";
import type { ChatMessage } from "@/lib/plan/state";
import type { FollowUp, Plan } from "@/lib/plan/types";
import { StopButton } from "@/components/thinking/ThinkingScreen";
import type { ChangeDraft } from "./useChangeDraft";

const RAIN_CHOICE: Choice = { id: RAIN_SWITCH.label, label: RAIN_SWITCH.label, question: null, request: RAIN_SWITCH.request };

/** A choice that stays picked until it is tapped again or sent. */
function ChoiceChip({ choice, draft }: { choice: Choice; draft: ChangeDraft }) {
  const isPicked = draft.has(choice.id);
  const Icon = isPicked ? Check : choice === RAIN_CHOICE ? Umbrella : Plus;
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      onClick={() => draft.toggle(choice)}
      className={`press pill pill-sm border text-sm transition-colors [--h:2rem] ${isPicked ? "border-red bg-red font-medium text-white" : "border-line bg-white text-ink hover:border-red hover:text-red"}`}
    >
      <Icon strokeWidth={isPicked ? 2 : 1.5} aria-hidden="true" />
      <span>{choice.label}</span>
    </button>
  );
}

/** The agent's questions. Several answers can be picked, also across questions. */
export function Answers({ followUps, draft }: { followUps: FollowUp[]; draft: ChangeDraft }) {
  return followUps.map((f) => (
    <div key={f.question} role="group" aria-label={f.question}>
      <p className="text-sm font-semibold text-ink">{f.question}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {f.options.map((option) => (
          <ChoiceChip key={option} choice={answerChoice(f.question, option)} draft={draft} />
        ))}
      </div>
    </div>
  ));
}

export function Suggestions({ plan, messages, draft }: { plan: Plan; messages: ChatMessage[]; draft: ChangeDraft }) {
  const choices = offerRainSwitch(plan.weather?.kind, false, messages) ? [RAIN_CHOICE, ...SUGGESTIONS] : SUGGESTIONS;
  return (
    <div role="group" aria-label="Quick changes">
      <p className="text-sm font-semibold text-ink">Quick changes</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {choices.map((choice) => (
          <ChoiceChip key={choice.id} choice={choice} draft={draft} />
        ))}
      </div>
    </div>
  );
}

function Picked({ draft }: { draft: ChangeDraft }) {
  return (
    <ul aria-label="Picked changes" className="mb-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
      {draft.choices.map((choice) => (
        <li key={choice.id} className="animate-reveal inline-flex items-center rounded-control bg-red-soft pl-2.5 text-sm text-red-dark">
          {choice.label}
          <button type="button" onClick={() => draft.toggle(choice)} aria-label={`Remove ${choice.label}`} className="grid size-8 place-items-center rounded-control hover:text-red">
            <X size={14} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

interface ChangeFormProps {
  busy: boolean;
  isOnline: boolean;
  draft: ChangeDraft;
  onStop: () => void;
  /** Off while the choices themselves are in view: the list would push them away under the finger. */
  showPicked: boolean;
}

/** What was picked, a field for own words, and one button that sends both. While it runs, the button says so next to Stop. */
export function ChangeForm(props: ChangeFormProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Sending and stopping replace the focused control, so the focus moves to this box, which stays.
  const keepFocus = () => ref.current?.focus({ preventScroll: true });
  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <FormOrProgress {...props} keepFocus={keepFocus} />
    </div>
  );
}

function FormOrProgress({ busy, isOnline, draft, onStop, showPicked, keepFocus }: ChangeFormProps & { keepFocus: () => void }) {
  if (busy) {
    return (
      <div className="flex min-h-11 items-center justify-between gap-2">
        <span role="status" className="inline-flex items-center gap-2 text-sm font-medium text-ink">
          <Loader2 size={16} strokeWidth={1.5} className="animate-spin text-red motion-reduce:animate-none" aria-hidden="true" /> Updating the plan
        </span>
        <StopButton
          onStop={() => {
            keepFocus();
            onStop();
          }}
        />
      </div>
    );
  }
  const canSend = draft.change !== null && isOnline;
  const hasPicks = draft.choices.length > 0;
  const send = () => {
    if (!canSend) return;
    keepFocus();
    draft.send();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {hasPicks && showPicked && <Picked draft={draft} />}
      <div className="flex items-end gap-2 rounded-control border border-line bg-white p-1 focus-within:border-red">
        <label htmlFor="refine" className="sr-only">
          Change the plan
        </label>
        <textarea
          id="refine"
          rows={1}
          value={draft.text}
          maxLength={500}
          onChange={(e) => draft.setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey) return;
            e.preventDefault();
            send();
          }}
          placeholder={hasPicks ? "Add anything else" : "Ask or change anything"}
          className="max-h-28 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-base text-ink outline-none"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={hasPicks ? undefined : "Send"}
          className={`press inline-flex h-9 flex-none items-center justify-center whitespace-nowrap rounded-control bg-red text-sm font-semibold text-white transition-colors hover:bg-red-dark disabled:opacity-40 ${hasPicks ? "px-3.5" : "w-9"}`}
        >
          {hasPicks ? "Update plan" : <ArrowUp size={18} strokeWidth={1.5} aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
