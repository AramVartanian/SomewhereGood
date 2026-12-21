"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { track } from "@/lib/analytics";
import { clearPlanState } from "@/lib/plan/persist";
import { browserStorage, readPlanRequest, type PlanHandoff } from "@/lib/plan/url";
import { planPath } from "@/lib/plans/id";
import { useIsClient } from "@/lib/useIsClient";
import { Spinner, ThinkingScreen } from "@/components/thinking/ThinkingScreen";
import { useToast } from "@/components/ui/Toast";
import { ErrorState } from "./ErrorState";
import { ResultsCanvas } from "./ResultsCanvas";
import { RestoreGuard } from "./RestoreGuard";
import { usePlanPage, type OpenProblem } from "./usePlanPage";

const RETRYABLE = new Set(["places_unavailable", "ai_unavailable", "timeout", "internal", "no_plan", "stopped"]);
const SAVE_FAILED = "Could not save that just now. Try again in a moment.";
const SETTINGS_CHANGE = {
  display: "Updated my settings",
  read: "",
  request: "I changed my settings (who, when, budget, distance, energy). Update the plan to fit them and keep what still fits.",
} as const;

const PROBLEM_TEXT: Record<OpenProblem, string> = {
  missing: "It was deleted, or it was not saved and is older than 30 days.",
  limited: "A lot of plans were opened in a short time. Give it a little while and try again.",
  offline: "There is no connection. The plan is still saved, so try again when you are back online.",
  unavailable: "The plan could not be opened just now. It is still saved, so try again in a moment.",
  bad_request: "The plan could not be opened just now. It is still saved, so try again in a moment.",
};

/** The plan in the address, or the one this tab just asked for. */
export function PlanView() {
  // What to show is read from the browser's storage, so the server renders nothing here.
  return useIsClient() ? <PlanFromAddress /> : null;
}

function PlanFromAddress() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [handoff] = useState(() => readPlanRequest(pathname, params, browserStorage()));

  useEffect(() => {
    if (!handoff) router.replace("/");
    // Old links carried the request in the address; from now on it is the plan's own.
    else if (pathname !== planPath(handoff.planId)) window.history.replaceState(null, "", planPath(handoff.planId));
  }, [handoff, pathname, router]);

  return handoff ? <PlanPage handoff={handoff} /> : null;
}

function Opening() {
  return (
    <main className="flex flex-1 items-center justify-center gap-3 px-5 py-24 text-muted" role="status">
      <Spinner /> Opening your plan
    </main>
  );
}

function PlanPage({ handoff }: { handoff: PlanHandoff }) {
  const { show, toast } = useToast({ isAboveChat: true });
  const onSaveFailed = useCallback(() => show({ text: SAVE_FAILED }), [show]);
  const page = usePlanPage(handoff, onSaveFailed);
  const { state, base, context, current, problem } = page;

  if (problem) {
    const isGone = problem === "missing";
    return (
      <ErrorState
        title={isGone ? "This plan is not here any more" : "Could not open this plan"}
        message={PROBLEM_TEXT[problem]}
        onRetry={isGone ? (base ? page.planFromRequest : undefined) : () => void page.load()}
        retryLabel={isGone ? "Plan it again" : undefined}
        back={{ href: "/plans", label: "Your plans" }}
      />
    );
  }
  if (state.phase === "error" && state.error) {
    const isStopped = state.error.code === "stopped";
    return (
      <ErrorState
        title={isStopped ? "Stopped" : undefined}
        message={isStopped ? "Nothing was planned. Your answers are still here." : state.error.message}
        retryLabel={isStopped ? "Plan it after all" : undefined}
        onRetry={RETRYABLE.has(state.error.code) ? page.planFromRequest : undefined}
      />
    );
  }
  // Nothing to show yet: either the planner is working, or the plan is on its way from the server.
  if (state.phase === "thinking" && !(handoff.isNew || state.steps.length > 0)) return <Opening />;
  if (state.phase === "thinking" || !current || !base) {
    return <ThinkingScreen request={base?.request ?? ""} ownWords={base?.ownWords ?? false} context={context} steps={state.steps} needs={state.needs} onStop={page.stop} />;
  }

  return (
    <RestoreGuard
      active={page.isRestored}
      onFailed={() => {
        // Drop what this tab kept and ask the server for the plan.
        clearPlanState(browserStorage());
        window.location.reload();
      }}
    >
      <ResultsCanvas
        page={page}
        plan={current}
        base={base}
        toast={show}
        onContextChange={(next) => page.change(SETTINGS_CHANGE, next)}
        onFeedback={(index, value) => {
          page.feedback(index, value);
          track("plan_feedback", { searchId: current.searchId, value });
        }}
      />
      {toast}
    </RestoreGuard>
  );
}
