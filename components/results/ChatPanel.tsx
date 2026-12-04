"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUp, ChevronDown, ChevronUp, Plus, ThumbsDown, ThumbsUp, TramFront, Umbrella } from "lucide-react";
import { track } from "@/lib/analytics";
import { offerRainSwitch, RAIN_SWITCH } from "@/lib/plan/rain";
import type { ChatMessage, StepView } from "@/lib/plan/state";
import type { SendKind } from "@/lib/plan/typedContext";
import type { FollowUp, Plan } from "@/lib/plan/types";
import { StepList } from "@/components/thinking/ThinkingScreen";

/** kind defaults to "typed" when display and request are the same text, else "action"; follow-up chips pass "answer". */
export type SendFn = (display: string, request: string, kind?: SendKind) => void;

interface ChatPanelProps {
  messages: ChatMessage[];
  steps: StepView[];
  busy: boolean;
  onSend: SendFn;
  onFeedback: (messageIndex: number, value: "yes" | "no") => void;
  /** "sidebar" on wide screens, "sheet" docked to the bottom elsewhere. */
  variant: "sidebar" | "sheet";
  /** The plan shown now; its forecast decides whether the rain switch is offered. */
  plan?: Plan | null;
}

const STARTERS = ["Make it cheaper", "Closer together", "Swap the last stop", "Add brunch tomorrow"];

function answerRequest(question: string, option: string): string {
  return `My answer to "${question}": ${option}. Update the current plan with this and keep what still fits.`;
}

function RainSwitch({ plan, messages, busy, onSend, compact = false }: Pick<ChatPanelProps, "plan" | "messages" | "busy" | "onSend"> & { compact?: boolean }) {
  if (!offerRainSwitch(plan?.weather?.kind, busy, messages)) return null;
  const send = () => {
    track("rain_switch", { kind: plan?.weather?.kind ?? null });
    onSend(RAIN_SWITCH.label, RAIN_SWITCH.request);
  };
  return (
    <button type="button" onClick={send} className={`inline-flex flex-none items-center gap-1.5 rounded-full border-[1.5px] border-line bg-white px-3 text-sm text-ink transition hover:border-red hover:text-red ${compact ? "py-1" : "mb-2 py-1.5"}`}>
      <Umbrella size={14} strokeWidth={1.5} aria-hidden="true" /> {RAIN_SWITCH.label}
    </button>
  );
}

function Composer({ busy, onSend }: Pick<ChatPanelProps, "busy" | "onSend">) {
  const [text, setText] = useState("");
  const submit = () => {
    const clean = text.trim();
    if (clean.length < 3 || busy) return;
    onSend(clean, clean);
    setText("");
  };
  return (
    <form
      className="flex items-end gap-2 rounded-2xl border-[1.5px] border-line bg-white p-1.5 focus-within:border-red"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="refine" className="sr-only">
        Change the plan
      </label>
      <textarea
        id="refine"
        rows={1}
        value={text}
        maxLength={500}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Ask anything, or say what to change"
        className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-base outline-none"
      />
      <button type="submit" disabled={busy || text.trim().length < 3} aria-label="Send" className="grid size-9 flex-none place-items-center rounded-full bg-red text-white disabled:opacity-40">
        <ArrowUp size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </form>
  );
}

function FollowUps({ followUps, busy, onSend }: { followUps: FollowUp[]; busy: boolean; onSend: SendFn }) {
  return (
    <div className="mt-3 space-y-3">
      {followUps.map((f) => (
        <div key={f.question}>
          <p className="text-sm font-semibold text-ink">{f.question}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {f.options.map((o) => (
              <button
                key={o}
                type="button"
                disabled={busy}
                onClick={() => onSend(o, answerRequest(f.question, o), "answer")}
                className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-line bg-white px-3 py-1.5 text-sm text-ink transition hover:border-red hover:text-red disabled:opacity-50"
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> {o}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Routes({ routes }: { routes: string[] }) {
  return (
    <div className="mt-3 rounded-xl bg-white px-3 py-2.5">
      <p className="text-xs font-medium text-muted">Getting there</p>
      {routes.map((r) => (
        <p key={r} className="mt-1 flex items-start gap-2 text-sm text-ink">
          <TramFront size={15} strokeWidth={1.5} className="mt-0.5 flex-none text-red" aria-hidden="true" /> {r}
        </p>
      ))}
    </div>
  );
}

function Feedback({ value, onPick }: { value: ChatMessage["feedback"]; onPick: (v: "yes" | "no") => void }) {
  if (value) return <p className="mt-3 text-xs text-muted">Thanks, that helps us get better.</p>;
  return (
    <div className="mt-3 flex items-center gap-2 text-xs text-muted">
      Was this helpful?
      <button type="button" onClick={() => onPick("yes")} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 hover:border-red hover:text-red">
        <ThumbsUp size={12} strokeWidth={1.5} aria-hidden="true" /> Yes
      </button>
      <button type="button" onClick={() => onPick("no")} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 hover:border-red hover:text-red">
        <ThumbsDown size={12} strokeWidth={1.5} aria-hidden="true" /> No
      </button>
    </div>
  );
}

function AssistantMessage({ message, index, isLatest, busy, onSend, onFeedback }: { message: ChatMessage; index: number; isLatest: boolean } & Pick<ChatPanelProps, "busy" | "onSend" | "onFeedback">) {
  return (
    <div className="text-base leading-relaxed text-ink">
      <p className={message.isError ? "text-red" : undefined}>{message.text}</p>
      {message.routes && message.routes.length > 0 && <Routes routes={message.routes} />}
      {isLatest && message.followUps && message.followUps.length > 0 && <FollowUps followUps={message.followUps} busy={busy} onSend={onSend} />}
      {isLatest && !message.isError && <Feedback value={message.feedback} onPick={(v) => onFeedback(index, v)} />}
    </div>
  );
}

function Thread({ messages, steps, busy, onSend, onFeedback }: Omit<ChatPanelProps, "variant">) {
  const endRef = useRef<HTMLDivElement>(null);
  const latestAssistant = messages.findLastIndex((m) => m.role === "assistant");
  useEffect(() => {
    // Block body on purpose: scrollIntoView returns a Promise in newer browsers,
    // and React would treat a returned value as the effect's cleanup.
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, steps.length]);

  return (
    <div className="space-y-4">
      {messages.map((m, i) =>
        m.role === "user" ? (
          <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl bg-red-soft px-3.5 py-2 text-base text-ink">
            {m.text}
          </p>
        ) : (
          <AssistantMessage key={i} message={m} index={i} isLatest={i === latestAssistant && !busy} busy={busy} onSend={onSend} onFeedback={onFeedback} />
        ),
      )}
      {busy && (
        <div className="text-sm">
          <StepList steps={steps} />
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}

export function ChatPanel(props: ChatPanelProps) {
  const { messages, busy, onSend, variant } = props;
  const [expanded, setExpanded] = useState(false);

  if (variant === "sidebar") {
    return (
      <aside className="sticky top-20 flex h-[calc(100dvh-6.5rem)] flex-col rounded-[20px] border border-line bg-paper" aria-label="Chat with your planner">
        <div className="border-b border-line px-4 py-3">
          <h2 className="t-heading">Your planner</h2>
          <p className="text-xs text-muted">Ask anything or tap an answer to change the plan.</p>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <Thread {...props} />
        </div>
        <div className="border-t border-line p-3">
          {!busy && messages.length <= 1 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => onSend(s, s)} className="rounded-full border border-line bg-white px-3 py-1 text-xs hover:border-red hover:text-red">
                  {s}
                </button>
              ))}
            </div>
          )}
          <RainSwitch plan={props.plan} messages={messages} busy={busy} onSend={onSend} />
          <Composer busy={busy} onSend={onSend} />
        </div>
      </aside>
    );
  }

  return <SheetChat {...props} expanded={expanded} onToggle={() => setExpanded((e) => !e)} />;
}

/** Keeps --chat-bar-h on the page equal to the bar's real height, so the map button and the page padding follow it. */
function useChatBarHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const sync = () => root.style.setProperty("--chat-bar-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    sync();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    observer?.observe(el);
    // The height is set either way, so it is removed either way when the bar goes.
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--chat-bar-h");
    };
  }, [ref]);
}

function SheetChat(props: ChatPanelProps & { expanded: boolean; onToggle: () => void }) {
  const { messages, busy, onSend, expanded, onToggle } = props;
  const barRef = useRef<HTMLElement>(null);
  useChatBarHeight(barRef);
  const latest = messages.findLast((m) => m.role === "assistant");
  const followUp = latest?.followUps?.[0];
  return (
    <section
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-[22px] border-t border-line bg-cream/97 px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 shadow-[0_-8px_30px_rgba(42,28,28,0.10)] backdrop-blur"
      aria-label="Chat with your planner"
    >
      {expanded && (
        <div className="mb-2 max-h-[60dvh] overflow-y-auto px-1">
          <Thread {...props} />
        </div>
      )}
      <div className="mb-1.5 flex h-8 items-center gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={expanded ? "Hide chat" : "Show chat"}
          className="grid size-8 flex-none place-items-center rounded-full text-muted"
        >
          {expanded ? <ChevronDown size={18} strokeWidth={1.5} aria-hidden="true" /> : <ChevronUp size={18} strokeWidth={1.5} aria-hidden="true" />}
        </button>
        {!expanded && busy && (
          <p className="min-w-0 flex-1 truncate text-sm text-muted" aria-live="polite">
            {props.steps.at(-1)?.text ?? "Updating your plan"}
          </p>
        )}
        {!expanded && !busy && latest && followUp && (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden">
            <RainSwitch compact plan={props.plan} messages={messages} busy={busy} onSend={onSend} />
            <span className={`block max-w-[14rem] flex-none truncate text-sm ${latest.isError ? "text-red" : "text-ink"}`}>{latest.text}</span>
            <span className="flex-none text-sm font-semibold text-ink">{followUp.question}</span>
            {followUp.options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => onSend(o, answerRequest(followUp.question, o), "answer")}
                className="inline-flex flex-none items-center gap-1 rounded-full border-[1.5px] border-line bg-white px-3 py-1 text-sm"
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> {o}
              </button>
            ))}
          </div>
        )}
        {!expanded && !busy && latest && !followUp && <RainSwitch compact plan={props.plan} messages={messages} busy={busy} onSend={onSend} />}
        {!expanded && !busy && latest && !followUp && (
          <button type="button" onClick={onToggle} tabIndex={-1} className={`min-w-0 flex-1 truncate text-left text-sm ${latest.isError ? "text-red" : "text-ink"}`}>
            {latest.text}
          </button>
        )}
      </div>
      {expanded && <RainSwitch plan={props.plan} messages={messages} busy={busy} onSend={onSend} />}
      <Composer busy={busy} onSend={onSend} />
    </section>
  );
}
