export function MapLegend({ pickMode = false }: { pickMode?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-surface-line bg-white px-3 py-1.5 text-[11px] text-ink-soft">
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-0.5 w-5 bg-water-500" />Pipe (arrow = flow)</span>
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-0.5 w-5 bg-attn-500" />Constrained</span>
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-0.5 w-5 bg-alert-500" />Suspected blocked</span>
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-full border-2 border-amber-400" />Upstream catchment</span>
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-full bg-attn-500" />Report (W/B/O/S = category, size = severity)</span>
      <span className="flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-full border border-dashed border-attn-500" />Cluster</span>
      {pickMode && <span className="font-semibold text-water-700">Click the map to place your report</span>}
    </div>
  );
}
