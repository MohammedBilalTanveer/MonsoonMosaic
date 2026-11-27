import type { Finding } from "../../types/api";
import { formatTimeRange } from "../../utils/formatters";
import { EvidenceBadge, PriorityBadge, StatusBadge } from "../common/Badges";

interface Props {
  findings: Finding[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function PatternList({ findings, selectedId, onSelect }: Props) {
  return (
    <ul className="space-y-2" aria-label="Pattern findings">
      {findings.map((f) => {
        const active = f.cluster_id === selectedId;
        return (
          <li key={f.cluster_id}>
            <button type="button" aria-pressed={active} onClick={() => onSelect(f.cluster_id)}
              className={`card w-full space-y-2 p-3 text-left transition-colors hover:border-water-500 ${active ? "border-water-600 ring-2 ring-water-500/30" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold">{f.cluster_id}</span>
                <StatusBadge status={f.verification_status} finding />
              </div>
              <p className="text-sm font-medium">
                {f.candidate_edge_id ? `Candidate segment ${f.candidate_edge_id}` : f.candidate_node_id ? `Candidate node ${f.candidate_node_id}` : "No shared network bottleneck identified"}
              </p>
              <p className="text-xs text-ink-soft">{f.area_label} · {f.report_ids.length} reports</p>
              <p className="text-xs text-ink-mute">{formatTimeRange(f.start_time, f.end_time)}</p>
              <div className="flex flex-wrap gap-1"><EvidenceBadge level={f.evidence_level} score={f.evidence_score} /><PriorityBadge label={f.priority.label} /></div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
