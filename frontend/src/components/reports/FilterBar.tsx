import { FilterX, Search } from "lucide-react";
import { useApp } from "../../app/AppContext";
import type { Category, ReportStatus } from "../../types/api";
import { CATEGORY_LABELS, REPORT_STATUS_LABELS } from "../../utils/formatters";

export const TIME_RANGES = [
  { value: "", label: "All time" },
  { value: "24", label: "Last 24 hours" },
  { value: "72", label: "Last 3 days" },
  { value: "168", label: "Last 7 days" },
];

export function FilterBar({ showSearch = true, total }: { showSearch?: boolean; total?: number }) {
  const { filters, setFilters } = useApp();
  const active = Boolean(filters.status || filters.category || filters.severity || filters.hours || filters.search);
  const set = (patch: Partial<typeof filters>) => setFilters({ ...filters, ...patch });

  return (
    <form role="search" aria-label="Filter reports" className="card-pad flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
      {showSearch && (
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="f-search" className="field-label">Search</label>
          <div className="relative">
            <Search size={14} aria-hidden className="absolute left-2.5 top-3 text-ink-mute" />
            <input id="f-search" className="field pl-8" placeholder="Text, place or ID" value={filters.search ?? ""} onChange={(e) => set({ search: e.target.value })} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor="f-time" className="field-label">Time range</label>
        <select id="f-time" className="field" value={String(filters.hours ?? "")} onChange={(e) => set({ hours: e.target.value ? Number(e.target.value) : "" })}>
          {TIME_RANGES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="f-cat" className="field-label">Category</label>
        <select id="f-cat" className="field" value={filters.category ?? ""} onChange={(e) => set({ category: e.target.value as Category | "" })}>
          <option value="">All</option>
          {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="f-sev" className="field-label">Severity</label>
        <select id="f-sev" className="field" value={String(filters.severity ?? "")} onChange={(e) => set({ severity: e.target.value ? Number(e.target.value) : "" })}>
          <option value="">All</option>
          {[1, 2, 3, 4, 5].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="f-status" className="field-label">Status</label>
        <select id="f-status" className="field" value={filters.status ?? ""} onChange={(e) => set({ status: e.target.value as ReportStatus | "" })}>
          <option value="">All</option>
          {(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map((s) => <option key={s} value={s}>{REPORT_STATUS_LABELS[s]}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-3 pb-1">
        <button type="button" className="btn-secondary btn-sm" disabled={!active} onClick={() => setFilters({ status: "", category: "", severity: "", hours: "", search: "" })}>
          <FilterX size={14} aria-hidden /> Clear
        </button>
        {total !== undefined && <span className="text-sm text-ink-soft" aria-live="polite">{total} report{total === 1 ? "" : "s"} shown</span>}
      </div>
    </form>
  );
}
