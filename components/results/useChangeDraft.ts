"use client";

import { useCallback, useMemo, useState } from "react";
import { composeChange, toggleChoice, type Choice, type PlanChange } from "@/lib/plan/choices";

export interface ChangeDraft {
  choices: readonly Choice[];
  text: string;
  /** Null while there is nothing to send. */
  change: PlanChange | null;
  has: (id: string) => boolean;
  toggle: (choice: Choice) => void;
  setText: (text: string) => void;
  send: () => void;
}

/** What the visitor picked and typed, kept until it is sent as one change. */
export function useChangeDraft(onSend: (change: PlanChange) => void): ChangeDraft {
  const [choices, setChoices] = useState<readonly Choice[]>([]);
  const [text, setText] = useState("");
  const change = useMemo(() => composeChange(choices, text), [choices, text]);
  const toggle = useCallback((choice: Choice) => setChoices((current) => toggleChoice(current, choice)), []);
  return {
    choices,
    text,
    change,
    has: (id) => choices.some((c) => c.id === id),
    toggle,
    setText,
    send: () => {
      if (!change) return;
      onSend(change);
      setChoices([]);
      setText("");
    },
  };
}
