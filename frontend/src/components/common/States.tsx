import { AlertTriangle, Inbox, RefreshCw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import type { ApiError } from "../../services/apiClient";

export function LoadingState({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-2 p-2">
      <span className="sr-only">{label}...</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-5 rounded" style={{ width: `${95 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError | Error; onRetry?: () => void }) {
  const offline = "offline" in error && (error as ApiError).offline;
  const Icon = offline ? WifiOff : AlertTriangle;
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-alert-500/40 bg-alert-50 p-4 text-sm text-alert-700">
      <div className="flex items-center gap-2 font-semibold">
        <Icon size={18} aria-hidden /> {offline ? "Connection problem" : "Something went wrong"}
      </div>
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-surface-line bg-surface-raised p-8 text-center text-sm text-ink-soft">
      <Inbox size={24} aria-hidden className="text-ink-mute" />
      <p className="font-semibold text-ink">{title}</p>
      {hint && <p className="max-w-md">{hint}</p>}
      {action}
    </div>
  );
}

export function QueryBoundary<T>({
  data,
  loading,
  error,
  onRetry,
  children,
  rows,
}: {
  data: T | undefined;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  children: (data: T) => ReactNode;
  rows?: number;
}) {
  if (data === undefined && error) return <ErrorState error={error} onRetry={onRetry} />;
  if (data === undefined && loading) return <LoadingState rows={rows} />;
  if (data === undefined) return null;
  return (
    <>
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {children(data)}
    </>
  );
}
