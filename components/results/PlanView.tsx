"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { track } from "@/lib/analytics";
import type { PlanContext, PlanRequestBody } from "@/lib/plan/types";
import { clearPlanState, loadPlanState, savePlanState } from "@/lib/plan/persist";
import { browserStorage, planQuery, readPlanRequest } from "@/lib/plan/url";
import { contextForRefinement, type SendKind } from "@/lib/plan/typedContext";
import { usePlanStream } from "@/lib/plan/usePlanStream";
import { useIsClient } from "@/lib/useIsClient";
import { ThinkingScreen } from "@/components/thinking/ThinkingScreen";
import { ErrorState } from "./ErrorState";
import { ResultsCanvas } from "./ResultsCanvas";
import { RestoreGuard } from "./RestoreGuard";

const MAX_PINS = 6;
const RETRYABLE = new Set(["places_unavailable", "ai_unavailable", "timeout", "internal", "no_plan"]);

function requestKeyOf(body: PlanRequestBody): string {
  return planQuery(body.request, body.location, body.context);
}

export function PlanView() {
  const router = useRouter();
  const params = useSearchParams();
  // The request lives in sessionStorage, which only exists in the browser; see the isClient gate below.
  const handoff = useRef(readPlanRequest(params, browserStorage()));
  const initial = useRef<PlanRequestBody | null>(handoff.current.body);
  const { state, run, select, feedback, restore } = usePlanStream();
  // Plans kept from before a reload or Back, for this same request only.
  const [saved] = useState(() => (initial.current ? loadPlanState(browserStorage(), requestKeyOf(initial.current)) : null));
  const [context, setContext] = useState<PlanContext | null>(saved?.context ?? initial.current?.context ?? null);
  const [pinned, setPinned] = useState<ReadonlySet<string>>(() => new Set(saved?.pinned ?? []));
  const started = useRef(false);
  // True while the plans shown are the ones restored from sessionStorage.
  const [showingSaved, setShowingSaved] = useState(Boolean(saved));

  useEffect(() => {
    if (!initial.current) {
      router.replace("/");
      return;
    }
    // Old links carried the request in the URL; tidy the address bar.
    if (handoff.current.fromUrl) window.history.replaceState(null, "", "/plan");
    if (started.current) return;
    started.current = true;
    if (saved) restore(saved);
    else void run(initial.current);
    // The stream hook aborts its request when the page unmounts. If React mounts again
    // (development double-mount, fast refresh), the plan has to be asked for again,
    // otherwise the page waits forever on a request that was cancelled.
    return () => {
      started.current = false;
    };
  }, [router, run, restore, saved]);

  useEffect(() => {
    const base = initial.current;
    if (!base || !context || state.sets.length === 0 || state.refining) return;
    savePlanState(browserStorage(), { requestKey: requestKeyOf(base), sets: state.sets, index: state.index, chat: state.chat, context, pinned: [...pinned], savedAt: Date.now() });
  }, [state.sets, state.index, state.chat, state.refining, context, pinned]);

  const current = state.sets[state.index];

  /**
   * Every change (chat, option chip, card action, settings) updates the current plan.
   * The page owns the settings on a refinement: what the visitor typed or chose is
   * merged here and sent, and the server reads nothing from the message.
   */
  const refine = useCallback(
    (display: string, request: string, nextContext?: PlanContext, sendKind?: SendKind) => {
      const base = initial.current;
      if (!base || !current) return;
      setShowingSaved(false);
      const kind = sendKind ?? (display === request ? "typed" : "action");
      track("refine", { searchId: current.searchId, kind: nextContext ? "settings" : kind === "typed" ? "chat" : kind });
      const settings = nextContext ?? context ?? base.context;
      // A chat message or chosen option that names a day, size or amount updates the settings row first.
      const merged = nextContext ? settings : contextForRefinement(settings, { display, request, kind }, new Date());
      if (merged !== settings) setContext(merged);
      void run(
        {
          request,
          location: base.location,
          context: merged,
          previousSearchId: current.searchId,
          pinnedPlaceIds: [...pinned],
        },
        display,
      );
    },
    [context, current, pinned, run],
  );

  const togglePin = useCallback((id: string) => {
    setPinned((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_PINS) next.add(id);
      track("pin", { placeId: id, pinned: next.has(id) });
      return next;
    });
  }, []);

  const isClient = useIsClient();
  // Server render and hydration show nothing, so they match; the browser then renders the plan.
  if (!isClient || !initial.current || !context) return null;
  // A saved plan is restored right after mount; skip the thinking screen meanwhile.
  if (saved && state.sets.length === 0) return null;
  const request = initial.current.request;

  if (state.phase === "error" && state.error) {
    return (
      <ErrorState
        message={state.error.message}
        request={request}
        canRetry={RETRYABLE.has(state.error.code)}
        onRetry={() => initial.current && void run(initial.current)}
      />
    );
  }
  if (state.phase === "thinking") return <ThinkingScreen request={request} ownWords={handoff.current.ownWords} context={context} steps={state.steps} needs={state.needs} />;

  return (
    <RestoreGuard
      active={showingSaved}
      onFailed={() => {
        // Drop the saved plans and plan again from the original request.
        clearPlanState(browserStorage());
        window.location.reload();
      }}
    >
      <ResultsCanvas
        state={state}
        request={request}
        context={context}
        pinned={pinned}
        onTogglePin={togglePin}
        onSend={(display, req, kind) => refine(display, req, undefined, kind)}
        onFeedback={(index, value) => {
          feedback(index, value);
          track("plan_feedback", { searchId: current?.searchId ?? null, value });
        }}
        onContextChange={(next) => {
          setContext(next);
          refine("Updated my settings", "I changed my settings (who, when, budget, distance, energy). Update the plan to fit them and keep what still fits.", next);
        }}
        onSelectSet={select}
      />
    </RestoreGuard>
  );
}
