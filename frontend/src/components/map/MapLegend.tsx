import { PALETTE } from "../../utils/networkPaths";

const Line = ({ color }: { color: string }) => <span aria-hidden className="inline-block h-[3px] w-5 rounded-full" style={{ background: color }} />;

export function MapLegend({ pickMode = false }: { pickMode?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-surface-line bg-surface/80 px-3 py-1.5 text-[11px] text-ink-soft">
      <span className="flex items-center gap-1.5"><Line color={PALETTE.pipe} />Pipe (arrow = flow)</span>
      <span className="flex items-center gap-1.5"><Line color={PALETTE.constrained} />Constrained</span>
      <span className="flex items-center gap-1.5"><Line color={PALETTE.candidate} />Candidate restriction</span>
      <span className="flex items-center gap-1.5"><Line color={PALETTE.upstream} />Upstream catchment</span>
      <span className="flex items-center gap-1.5"><Line color={PALETTE.downstream} />Downstream path</span>
      <span className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#f5a623" }} />Report (letter = category, size = severity)</span>
      <span className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-3 rounded-full border border-dashed" style={{ borderColor: PALETTE.cluster }} />Cluster area</span>
      {pickMode && <span className="font-semibold text-water-700">Click the map to place your report</span>}
    </div>
  );
}
