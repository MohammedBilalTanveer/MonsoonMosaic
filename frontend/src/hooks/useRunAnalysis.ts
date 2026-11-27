import { useCallback, useState } from "react";
import { useApp } from "../app/AppContext";
import { analysisApi } from "../services/api";
import { ApiError } from "../services/apiClient";
import { invalidateAll } from "./useQuery";

/** Explicit "Run analysis" action shared by the top bar, overview and pattern pages. */
export function useRunAnalysis() {
  const { notify } = useApp();
  const [running, setRunning] = useState(false);
  const run = useCallback(async () => {
    setRunning(true);
    try {
      const result = await analysisApi.run();
      invalidateAll();
      notify(`Analysis complete: ${result.summary?.clusters ?? 0} pattern(s) found`);
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Analysis failed", "error");
    } finally {
      setRunning(false);
    }
  }, [notify]);
  return { run, running };
}
