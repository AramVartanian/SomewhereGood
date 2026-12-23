"use client";

import { useState } from "react";
import { Bookmark, Check, ChevronDown, Download, Loader2 } from "lucide-react";
import { track } from "@/lib/analytics";
import { downloadPlanPdf } from "@/lib/plans/client";
import type { Plan } from "@/lib/plan/types";
import { ShareButton } from "@/components/share/ShareButton";
import { usePopover } from "@/components/ui/usePopover";
import { ACTION, ACTION_DONE, ACTION_IDLE } from "./actionStyle";

const DONE_MS = 3_000;

interface PlanActionsProps {
  planId: string;
  plan: Plan;
  isKept: boolean;
  /** The plan is on the server and there is a connection. */
  isReady: boolean;
  onKeep: (kept: boolean) => void;
  onPdfFailed: () => void;
}

/** Save, Share and PDF. Each button turns into its own result. */
export function PlanActions({ planId, plan, isKept, isReady, onKeep, onPdfFailed }: PlanActionsProps) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Keep or send this plan">
      <button
        type="button"
        aria-pressed={isKept}
        disabled={!isReady}
        title={isKept ? "Saved in Your plans. Tap to undo" : "Keep it in Your plans for a year"}
        onClick={() => onKeep(!isKept)}
        className={`${ACTION} ${isKept ? ACTION_DONE : ACTION_IDLE}`}
      >
        <Bookmark key={String(isKept)} size={17} strokeWidth={1.5} fill={isKept ? "currentColor" : "none"} className={isKept ? "animate-heart" : undefined} aria-hidden="true" />
        <span className="sr-only">{isKept ? "Saved" : "Save"}</span>
      </button>
      <ShareButton planId={planId} searchId={plan.searchId} title={plan.title} disabled={!isReady} />
      <PdfButton key={plan.searchId} planId={planId} plan={plan} disabled={!isReady} onFailed={onPdfFailed} />
    </div>
  );
}

function PdfButton({ planId, plan, disabled, onFailed }: { planId: string; plan: Plan; disabled: boolean; onFailed: () => void }) {
  const [phase, setPhase] = useState<"idle" | "making" | "done">("idle");
  const make = async () => {
    setPhase("making");
    const isDone = await downloadPlanPdf(planId, plan.searchId, plan.title);
    setPhase(isDone ? "done" : "idle");
    if (!isDone) return onFailed();
    track("plan_pdf", { searchId: plan.searchId });
    setTimeout(() => setPhase("idle"), DONE_MS);
  };
  const Icon = phase === "making" ? Loader2 : phase === "done" ? Check : Download;
  return (
    <button
      type="button"
      title="Download as PDF"
      disabled={disabled || phase === "making"}
      onClick={() => void make()}
      className={`${ACTION} ${phase === "done" ? ACTION_DONE : ACTION_IDLE}`}>
      <Icon size={17} strokeWidth={1.5} className={phase === "making" ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden="true" />
      <span aria-live="polite" className="sr-only">{phase === "making" ? "Making PDF" : phase === "done" ? "Downloaded" : "PDF"}</span>
    </button>
  );
}

/** Earlier versions by title, so it is clear what a tap goes back to. */
export function VersionMenu({ sets, index, disabled, onSelect }: { sets: Plan[]; index: number; disabled: boolean; onSelect: (index: number) => void }) {
  const { isOpen, open, close, rootRef, buttonRef } = usePopover();
  if (sets.length < 2) return null;
  return (
    <div ref={rootRef} className="relative -mr-2 flex-none">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        onClick={isOpen ? close : open}
        className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-control px-2 text-sm text-muted transition-colors hover:text-red disabled:opacity-50"
      >
        Version {index + 1} of {sets.length}
        <ChevronDown size={15} strokeWidth={1.5} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {isOpen && (
        <ol aria-label="Plan versions" className="animate-popover absolute right-0 top-full z-30 mt-1 max-h-80 w-[min(340px,calc(100vw-32px))] origin-top-right overflow-y-auto rounded-card border border-line bg-paper p-2 shadow-popover">
          {sets.map((set, i) => (
            <li key={set.searchId}>
              <button
                type="button"
                aria-current={i === index ? "true" : undefined}
                onClick={() => {
                  onSelect(i);
                  close();
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-control px-2.5 py-2 text-left text-sm hover:bg-red-soft ${i === index ? "font-semibold text-red" : "text-ink"}`}
              >
                <span className="w-4 flex-none tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">{set.title}</span>
                {i === index && <Check size={15} strokeWidth={1.75} className="flex-none" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
