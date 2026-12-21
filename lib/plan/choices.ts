/** Changes a visitor has picked in the side panel but not sent yet. */

export interface Choice {
  /** Question and option together, or the suggestion's own text. */
  id: string;
  label: string;
  /** The agent's question this answers; null for a suggestion such as "Make it cheaper". */
  question: string | null;
  /** What a suggestion asks for when its label is too short to say it. */
  request?: string;
}

/** One change to the plan, ready to send. */
export interface PlanChange {
  /** What the chat shows. */
  display: string;
  /** What the planner gets. */
  request: string;
  /** The visitor's own words and answers: a day, a size or an amount in here updates the settings. */
  read: string;
}

const MAX_DISPLAY = 500;

export const SUGGESTIONS: readonly Choice[] = ["Make it cheaper", "Closer together", "Swap the last stop", "Add brunch tomorrow"].map((label) => ({ id: label, label, question: null }));

export function answerChoice(question: string, option: string): Choice {
  return { id: `${question}:${option}`, label: option, question };
}

/** Picks it, or takes it back when it was picked. */
export function toggleChoice(choices: readonly Choice[], choice: Choice): Choice[] {
  return choices.some((c) => c.id === choice.id) ? choices.filter((c) => c.id !== choice.id) : [...choices, choice];
}

function answersText(choices: readonly Choice[]): string[] {
  const questions = [...new Set(choices.flatMap((c) => (c.question ? [c.question] : [])))];
  return questions.map((question) => {
    const options = choices.filter((c) => c.question === question).map((c) => c.label);
    return `My answer to "${question}": ${options.join(" and ")}.`;
  });
}

/** Everything picked and typed as one change; null when there is nothing to send. */
export function composeChange(choices: readonly Choice[], typed: string): PlanChange | null {
  const text = typed.trim();
  if (choices.length === 0) return text.length < 3 ? null : { display: text, request: text, read: text };
  const suggestions = choices.filter((c) => c.question === null).map((c) => `${(c.request ?? c.label).replace(/\.$/, "")}.`);
  const answers = choices.filter((c) => c.question !== null);
  return {
    display: [choices.map((c) => c.label).join(", "), text].filter(Boolean).join(". ").slice(0, MAX_DISPLAY),
    request: [...answersText(answers), ...suggestions, text, "Update the current plan with all of this and keep what still fits."].filter(Boolean).join(" "),
    read: [...answers.map((c) => c.label), text].filter(Boolean).join(". "),
  };
}
