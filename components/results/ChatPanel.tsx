"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ChevronDown, ChevronUp, ThumbsDown, ThumbsUp, TramFront } from "lucide-react";
import { trackChatBarHeight } from "@/lib/chatBarHeight";
import type { ChatMessage, StepView } from "@/lib/plan/state";
import type { Plan } from "@/lib/plan/types";
import { StepList } from "@/components/thinking/ThinkingScreen";
import { Answers, ChangeForm, Suggestions } from "./ChangeForm";
import type { ChangeDraft } from "./useChangeDraft";

interface ChatPanelProps {
  messages: ChatMessage[];
  steps: StepView[];
  busy: boolean;
  isOnline: boolean;
  draft: ChangeDraft;
  onStop: () => void;
  onFeedback: (messageIndex: number, value: "yes" | "no") => void;
  /** "sidebar" on wide screens, "sheet" docked to the bottom elsewhere. */
  variant: "sidebar" | "sheet";
  /** The plan shown now; its forecast decides whether the rain switch is offered. */
  plan: Plan;
}

/** The newest reply that came with a plan; an error after it does not take its questions away. */
function latestReply(messages: ChatMessage[]): { message: ChatMessage; index: number } | null {
  const index = messages.findLastIndex((m) => m.role === "assistant" && !m.isError);
  return index === -1 ? null : { message: messages[index], index };
}

function Routes({ routes }: { routes: string[] }) {
  return (
    <div className="mt-3 rounded-card border border-line bg-white px-3 py-2.5">
      <p className="text-xs font-medium text-muted">Getting there</p>
      {routes.map((r) => (
        <p key={r} className="mt-1 flex items-start gap-2 text-sm text-ink">
          <TramFront size={15} strokeWidth={1.5} className="mt-0.5 flex-none text-red" aria-hidden="true" /> {r}
        </p>
      ))}
    </div>
  );
}

const RATINGS = [
  { value: "yes", label: "Good answer", Icon: ThumbsUp },
  { value: "no", label: "Bad answer", Icon: ThumbsDown },
] as const;

/** Thumbs up and down under the latest answer, no question around them. The chosen one stays filled; the other can still be picked. */
function Feedback({ value, onPick }: { value: ChatMessage["feedback"]; onPick: (v: "yes" | "no") => void }) {
  return (
    <div className="-ml-2 flex items-center">
      {RATINGS.map(({ value: rating, label, Icon }) => {
        const isPicked = value === rating;
        return (
          <button
            key={rating}
            type="button"
            aria-label={label}
            aria-pressed={isPicked}
            onClick={() => !isPicked && onPick(rating)}
            className={`press grid size-9 place-items-center rounded-full transition-colors hover:bg-red-soft ${isPicked ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            <Icon size={16} strokeWidth={1.5} fill={isPicked ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

function Message({ message }: { message: ChatMessage }) {
  if (message.role === "user") return <p className="ml-auto w-fit max-w-[85%] rounded-card bg-red-soft px-3.5 py-2 text-chat text-ink">{message.text}</p>;
  return (
    <div className="text-chat text-ink">
      <p className={message.isError ? "text-red" : undefined}>{message.text}</p>
      {message.routes && message.routes.length > 0 && <Routes routes={message.routes} />}
    </div>
  );
}

function Thread({ messages, steps, busy, draft, onFeedback, plan }: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const latest = latestReply(messages);
  useEffect(() => {
    // Block body on purpose: scrollIntoView returns a Promise in newer browsers,
    // and React would treat a returned value as the effect's cleanup.
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, steps.length]);

  return (
    <div className="space-y-4">
      {messages.map((m, i) => (
        <Message key={i} message={m} />
      ))}
      {busy ? (
        <div className="text-sm">
          <StepList steps={steps} />
        </div>
      ) : (
        <>
          {latest && <Answers followUps={latest.message.followUps ?? []} draft={draft} />}
          <Suggestions plan={plan} messages={messages} draft={draft} />
          {latest && <Feedback value={latest.message.feedback} onPick={(v) => onFeedback(latest.index, v)} />}
        </>
      )}
      <div ref={endRef} />
    </div>
  );
}

export function ChatPanel(props: ChatPanelProps) {
  if (props.variant === "sheet") return <SheetChat {...props} />;
  return (
    <aside className="sticky top-20 flex h-[calc(100dvh-6.5rem)] flex-col rounded-card border border-line bg-paper" aria-label="Chat with the agent">
      <div className="border-b border-line px-4 py-3">
        <h2 className="t-heading">Change the plan</h2>
        <p className="mt-0.5 text-xs text-muted">Pick as many as you like, add your own words, then update once.</p>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <Thread {...props} />
      </div>
      <div className="border-t border-line p-3">
        <ChangeForm busy={props.busy} isOnline={props.isOnline} draft={props.draft} onStop={props.onStop} showPicked />
      </div>
    </aside>
  );
}

/** Keeps --chat-bar-h on the page equal to the bar's real height, so the map button and the page padding follow it. */
function useChatBarHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return trackChatBarHeight(el, document.documentElement, typeof ResizeObserver === "undefined" ? undefined : ResizeObserver);
  }, [ref]);
}

function SheetChat(props: ChatPanelProps) {
  const { messages, steps, busy, draft } = props;
  const [expanded, setExpanded] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  useChatBarHeight(barRef);
  const last = messages.findLast((m) => m.role === "assistant");
  const summary = busy ? (steps.at(-1)?.text ?? "Updating your plan") : (last?.text ?? "Change the plan");
  const Icon = expanded ? ChevronDown : ChevronUp;
  return (
    <section
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-card border-t border-line bg-cream px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 shadow-[0_-8px_30px_rgba(28,26,23,0.10)]"
      aria-label="Chat with the agent"
    >
      <div className="mx-auto max-w-[760px]">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-label={expanded ? "Hide chat" : "Show chat and ideas"}
          className="mb-1.5 flex h-8 w-full items-center gap-2 rounded-control px-1 text-left"
        >
          <span className={`min-w-0 flex-1 truncate text-sm ${last?.isError && !busy ? "text-red" : "text-ink"}`} aria-live="polite">
            {expanded ? "Change the plan" : summary}
          </span>
          {!expanded && !busy && <span className="flex-none text-sm font-semibold text-red">Ideas</span>}
          <Icon size={18} strokeWidth={1.5} className="flex-none text-muted" aria-hidden="true" />
        </button>
        {expanded && (
          <div className="mb-2 max-h-[50dvh] overflow-y-auto px-1">
            <Thread {...props} />
          </div>
        )}
        <ChangeForm busy={busy} isOnline={props.isOnline} draft={draft} onStop={props.onStop} showPicked={!expanded} />
      </div>
    </section>
  );
}
