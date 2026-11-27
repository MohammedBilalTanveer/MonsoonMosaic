import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { scenarioApi } from "../services/api";
import { ApiError } from "../services/apiClient";
import type { Scenario, ScenarioFrame } from "../types/api";
import { buildStages, frameRequest, initialReplay, replayReducer, stageDurationMs } from "./machine";

/**
 * Drives a replay: the reducer chooses the stage, this hook fetches the backend frame that the
 * stage needs and only advances (when playing) after that frame has arrived. Frames are cached
 * per (step, analyse) so stepping back and forth never refetches.
 */
export function useReplay(scenario: Scenario | undefined, autoplay: boolean) {
  const reportCount = scenario?.total_steps ?? 0;
  const stages = useMemo(() => buildStages(reportCount), [reportCount]);
  const [state, dispatch] = useReducer(replayReducer, initialReplay(stages.length));
  const cache = useRef(new Map<string, ScenarioFrame>());
  const [frame, setFrame] = useState<ScenarioFrame | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const autoplayUsed = useRef(false);

  // New scenario: clear cache and restart.
  useEffect(() => {
    cache.current = new Map();
    setFrame(null);
    if (!scenario) return;
    const auto = autoplay && !autoplayUsed.current;
    autoplayUsed.current = autoplayUsed.current || auto;
    dispatch({ type: "load", total: stages.length, autoplay: auto });
  }, [scenario?.id, stages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const stage = stages[Math.min(state.stage, stages.length - 1)];
  const req = stage ? frameRequest(stage, reportCount) : null;
  const key = req ? `${req.step}:${req.analyse}` : "";
  const ready = Boolean(frame && req && frame.step === req.step && frame.analysed === req.analyse);

  useEffect(() => {
    if (!scenario || !req) return;
    const hit = cache.current.get(key);
    if (hit) {
      setFrame(hit);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    scenarioApi
      .frame(scenario.id, req.step, req.analyse, controller.signal)
      .then((f) => {
        cache.current.set(key, f);
        setFrame(f);
        setError(null);
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof ApiError ? e : new ApiError("Could not load the replay frame."));
        dispatch({ type: "pause" });
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [scenario?.id, key, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // Advance only after the current stage's real data is on screen.
  useEffect(() => {
    if (!state.playing || !ready || !stage) return;
    const t = setTimeout(() => dispatch({ type: "tick" }), stageDurationMs(stage.kind, state.speed));
    return () => clearTimeout(t);
  }, [state.playing, state.stage, state.speed, ready, stage]);

  return { stages, stage, state, dispatch, frame, ready, loading, error, retry: () => setRetry((n) => n + 1) };
}
