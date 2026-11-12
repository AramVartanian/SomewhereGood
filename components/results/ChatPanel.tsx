"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { ChatMessage, StepView } from "@/lib/plan/state";
import { StepList } from "@/components/thinking/ThinkingScreen";

interface ChatPanelProps {
  messages: ChatMessage[];
  steps: StepView[];
  busy: boolean;
  onSend: (text: string) => void;
  /** "sidebar" on wide screens, "bar" fixed to the bottom on mobile. */
  variant: "sidebar" | "bar";
}

const SUGGESTIONS = ["Make it cheaper", "Closer together", "Swap the last stop", "Add brunch tomorrow"];

function Composer({ busy, onSend }: Pick<ChatPanelProps, "busy" | "onSend">) {
  const [text, setText] = useState("");
  const submit = () => {
    const clean = text.trim();
    if (clean.length < 3 || busy) return;
    onSend(clean);
    setText("");
  };
  return (
    <form
      className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 focus-within:border-red"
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
        placeholder="Cheaper, closer to Langstrasse, swap the club..."
        className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] outline-none"
      />
      <button
        type="submit"
        disabled={busy || text.trim().length < 3}
        aria-label="Send"
        className="grid size-9 flex-none place-items-center rounded-full bg-red text-white disabled:opacity-40"
      >
        <ArrowUp size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </form>
  );
}

export function ChatPanel({ messages, steps, busy, onSend, variant }: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Block body on purpose: scrollIntoView returns a Promise in newer browsers,
    // and React would treat a returned value as the effect's cleanup.
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, steps.length]);

  if (variant === "bar") {
    return (
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/95 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-2 backdrop-blur">
        {busy && steps.length > 0 && <p className="mb-1.5 truncate px-1 text-xs text-muted" aria-live="polite">{steps.at(-1)?.text}</p>}
        <Composer busy={busy} onSend={onSend} />
      </div>
    );
  }

  return (
    <aside className="sticky top-4 flex h-[calc(100dvh-2rem)] flex-col rounded-[20px] border border-line bg-paper" aria-label="Refine your plan">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, i) => (
          <p
            key={i}
            className={`max-w-[90%] rounded-2xl px-3.5 py-2 text-sm ${
              m.role === "user" ? "ml-auto bg-red-soft text-ink" : m.isError ? "bg-white text-red" : "bg-white text-ink"
            }`}
          >
            {m.text}
          </p>
        ))}
        {busy && (
          <div className="text-sm">
            <StepList steps={steps} />
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="border-t border-line p-3">
        {!busy && messages.length <= 1 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => onSend(s)} className="rounded-full border border-line bg-white px-3 py-1 text-xs hover:border-red hover:text-red">
                {s}
              </button>
            ))}
          </div>
        )}
        <Composer busy={busy} onSend={onSend} />
      </div>
    </aside>
  );
}
