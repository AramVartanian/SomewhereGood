"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { keptInPlan, placeLibrary } from "@/lib/places/library";
import { loadPlanState, savePlanState, type PlanBase, type SavedPlanState } from "@/lib/plan/persist";
import type { PlanChange } from "@/lib/plan/choices";
import { contextForRefinement } from "@/lib/plan/typedContext";
import type { PlanContext, PlanPlace, PlanRequestBody } from "@/lib/plan/types";
import { browserStorage, EMPTY_CONTEXT, markStarted, type PlanHandoff } from "@/lib/plan/url";
import { usePlanStream } from "@/lib/plan/usePlanStream";
import { savePrefs, type FetchedPlan } from "@/lib/plans/client";
import { planLibrary } from "@/lib/plans/library";
import { NO_PREFS, type PlanPrefs } from "@/lib/plans/types";
import { usePlaces } from "@/lib/useLibrary";

/** Coming back to the tab asks for news at most this often. */
const NEWS_EVERY_MS = 30_000;

export type OpenProblem = Extract<FetchedPlan, { ok: false }>["reason"];

function baseOf(handoff: PlanHandoff): PlanBase | null {
  return handoff.body ? { request: handoff.body.request, location: handoff.body.location, ownWords: handoff.ownWords } : null;
}

/** Saved by the visitor and booked stops; what the server does not take is taken back. */
function usePrefs(planId: string, isNew: boolean, onFailed: () => void) {
  const [prefs, setPrefs] = useState<PlanPrefs | null>(isNew ? NO_PREFS : null);
  const change = useCallback(
    async (patch: Partial<PlanPrefs>) => {
      const before = prefs ?? NO_PREFS;
      setPrefs({ ...before, ...patch });
      if (await savePrefs(planId, patch)) return true;
      setPrefs(before);
      onFailed();
      return false;
    },
    [onFailed, planId, prefs],
  );
  return { prefs, setPrefs, change };
}

/** Everything the plan page does: plan, change, stop, keep, and stay in step with the server. */
export function usePlanPage(handoff: PlanHandoff, onSaveFailed: () => void) {
  const { planId } = handoff;
  const [saved] = useState<SavedPlanState | null>(() => (handoff.isNew ? null : loadPlanState(browserStorage(), planId)));
  const [base, setBase] = useState<PlanBase | null>(saved?.base ?? baseOf(handoff));
  const [context, setContext] = useState<PlanContext>(saved?.context ?? handoff.body?.context ?? EMPTY_CONTEXT);
  /** Null until the server has answered. False: this plan only lives in this tab. */
  const [isOnServer, setIsOnServer] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<OpenProblem | null>(null);
  const { state, run, stop, select, feedback, restore, open } = usePlanStream(planId, setIsOnServer);
  const { prefs, setPrefs, change: changePrefs } = usePrefs(planId, handoff.isNew, onSaveFailed);
  const places = usePlaces();
  const hearted = useMemo(() => new Set(places.map((p) => p.id)), [places]);
  const current = state.sets[state.index];
  const newest = state.sets.at(-1);
  const lastNews = useRef(0);
  const hasPlan = useRef(false);
  useEffect(() => {
    hasPlan.current = state.sets.length > 0;
  }, [state.sets]);
  /** Since when this tab holds the places it shows; a reload must not make them look new. */
  const contentSince = useRef<number | null>(saved?.savedAt ?? null);

  const planFromRequest = useCallback(() => {
    const body = base ? { ...base, context } : handoff.body ? { ...handoff.body, ownWords: handoff.ownWords } : null;
    if (!body) return false;
    setProblem(null);
    setPrefs((p) => p ?? NO_PREFS);
    markStarted(browserStorage(), handoff);
    void run(body);
    return true;
  }, [base, context, handoff, run, setPrefs]);

  const load = useCallback(async () => {
    lastNews.current = Date.now();
    setProblem(null);
    const opened = await open();
    if (opened.ok) {
      setBase({ request: opened.request, location: opened.location, ownWords: opened.ownWords });
      setContext(opened.context);
      setPrefs(opened.prefs);
      setIsOnServer(true);
      return;
    }
    if (opened.reason === "missing") setIsOnServer(false);
    // With a plan on screen it stays readable; only without one say what is wrong.
    if (!saved && !hasPlan.current) setProblem(opened.reason);
  }, [open, saved, setPrefs]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    // A moment later, so the double mount in development does not plan twice.
    const timer = setTimeout(() => {
      started.current = true;
      if (handoff.isNew) return void planFromRequest();
      if (saved) restore(saved);
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [handoff.isNew, load, planFromRequest, restore, saved]);

  // Another tab or device may have changed the plan meanwhile.
  useEffect(() => {
    const onVisible = () => {
      const isDue = Date.now() - lastNews.current > NEWS_EVERY_MS;
      if (document.visibilityState === "visible" && isOnServer && !state.refining && state.phase === "results" && isDue) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isOnServer, load, state.phase, state.refining]);

  useEffect(() => {
    if (!base || state.sets.length === 0 || state.refining) return;
    contentSince.current ??= Date.now();
    savePlanState(browserStorage(), { planId, base, sets: state.sets, index: state.index, chat: state.chat, context, savedAt: contentSince.current });
  }, [base, context, planId, state.chat, state.index, state.refining, state.sets]);

  useEffect(() => {
    if (newest && !newest.unopened && prefs && isOnServer) planLibrary.remember(planId, newest, prefs.kept);
  }, [isOnServer, newest, planId, prefs]);

  /**
   * Every change updates the plan on screen. The page owns the settings on a
   * change: what the visitor typed or chose is merged here and sent, and the
   * server reads nothing from the message.
   */
  const change = useCallback(
    ({ display, request, read }: PlanChange, nextContext?: PlanContext) => {
      if (!base || !current || current.unopened) return;
      track("refine", { searchId: current.searchId, kind: nextContext ? "settings" : read ? "chat" : "action" });
      const merged = nextContext ?? contextForRefinement(context, { display, request: read, kind: "typed" }, new Date(), current.timeZone);
      setContext(merged);
      const body: PlanRequestBody = { request, location: base.location, context: merged, previousSearchId: current.searchId, pinnedPlaceIds: keptInPlan(current, hearted) };
      // Not on the server yet: send what it needs to keep the plan from now on.
      const keepFrom = isOnServer === false ? { base: { request: base.request, ownWords: base.ownWords } } : {};
      void run({ ...body, ...keepFrom }, display);
    },
    [base, context, current, hearted, isOnServer, run],
  );

  /** Adds the place to Your places or takes it out. "full" when there is no room for another. */
  const toggleHeart = useCallback(
    (place: PlanPlace): "added" | "removed" | "full" => {
      const isHearted = hearted.has(place.id);
      track("pin", { placeId: place.id, pinned: !isHearted });
      if (isHearted || !current || !base) {
        placeLibrary.remove(place.id);
        return "removed";
      }
      return placeLibrary.add(place, current, base.location) ? "added" : "full";
    },
    [base, current, hearted],
  );

  return { planId, state, base, context, current, prefs: prefs ?? NO_PREFS, isOnServer, problem, hearted, isRestored: Boolean(saved), load, planFromRequest, change, changePrefs, toggleHeart, stop, select, feedback };
}

export type PlanPage = ReturnType<typeof usePlanPage>;
