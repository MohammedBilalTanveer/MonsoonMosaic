import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { ReportFilters } from "../types/api";

export interface Selection {
  reportId?: string;
  clusterId?: string;
  nodeId?: string;
  edgeId?: string;
}

export interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}

interface AppState {
  selection: Selection;
  select: (patch: Selection, replace?: boolean) => void;
  clearSelection: () => void;
  filters: ReportFilters;
  setFilters: (f: ReportFilters) => void;
  toasts: Toast[];
  notify: (message: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: number) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection>({});
  const [filters, setFilters] = useState<ReportFilters>({ status: "", category: "", severity: "", hours: "", search: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const select = useCallback((patch: Selection, replace = false) => {
    setSelection((prev) => (replace ? { ...patch } : { ...prev, ...patch }));
  }, []);
  const clearSelection = useCallback(() => setSelection({}), []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (message: string, kind: Toast["kind"] = "success") => {
      const id = nextId.current++;
      setToasts((t) => [...t, { id, kind, message }]);
      setTimeout(() => dismissToast(id), kind === "error" ? 8000 : 4500);
    },
    [dismissToast],
  );

  const value = useMemo(
    () => ({ selection, select, clearSelection, filters, setFilters, toasts, notify, dismissToast }),
    [selection, select, clearSelection, filters, toasts, notify, dismissToast],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
