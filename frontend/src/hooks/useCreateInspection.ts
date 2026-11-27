import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../app/AppContext";
import { inspectionApi } from "../services/api";
import { ApiError } from "../services/apiClient";
import { invalidateAll } from "./useQuery";

/** Create an inspection task from a finding (real API call), then open it in the Inspections view. */
export function useCreateInspection() {
  const { notify } = useApp();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const create = useCallback(
    async (clusterId: string, opts: { team?: string | null; notes?: string | null; open?: boolean } = {}) => {
      setCreating(true);
      try {
        const task = await inspectionApi.create(clusterId, opts.team, opts.notes);
        invalidateAll();
        notify(`Inspection task ${task.id} created for ${clusterId}. The finding is still unverified.`);
        if (opts.open !== false) navigate(`/inspections?task=${task.id}`);
        return task;
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : "Could not create the inspection task.";
        notify(msg, e instanceof ApiError && e.status === 409 ? "info" : "error");
        if (e instanceof ApiError && e.status === 409 && opts.open !== false) navigate("/inspections");
        return null;
      } finally {
        setCreating(false);
      }
    },
    [navigate, notify],
  );
  return { create, creating };
}
