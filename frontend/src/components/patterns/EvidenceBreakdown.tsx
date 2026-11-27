import { Info } from "lucide-react";
import type { Finding } from "../../types/api";
import { EVIDENCE_COMPONENT_HELP, EVIDENCE_COMPONENT_LABELS } from "../../utils/formatters";
import { EvidenceBadge } from "../common/Badges";

export function EvidenceBreakdown({ finding }: { finding: Finding }) {
  const keys = Object.keys(finding.evidence_weights);
  const capped = finding.no_bottleneck_reason !== null && !finding.candidate_edge_id && !finding.candidate_node_id;
  return (
    <section aria-labelledby={`eb-${finding.cluster_id}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`eb-${finding.cluster_id}`}>Evidence score breakdown</h3>
        <EvidenceBadge level={finding.evidence_level} score={finding.evidence_score} />
      </div>
      <ul className="space-y-2">
        {keys.map((k) => {
          const raw = finding.evidence_breakdown[k] ?? 0;
          const weight = finding.evidence_weights[k];
          const pts = finding.evidence_contributions[k] ?? 0;
          return (
            <li key={k}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-ink" title={EVIDENCE_COMPONENT_HELP[k]}>{EVIDENCE_COMPONENT_LABELS[k] ?? k}</span>
                <span className="tabular-nums text-ink-soft">{raw.toFixed(2)} × {weight} = <strong className="text-ink">{pts.toFixed(1)}</strong> / {weight} pts</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-alt" role="img" aria-label={`${EVIDENCE_COMPONENT_LABELS[k]} ${Math.round(raw * 100)} percent`}>
                <div className="h-full rounded-full bg-water-500" style={{ width: `${Math.round(raw * 100)}%` }} />
              </div>
              <p className="mt-0.5 text-[11px] text-ink-mute">{EVIDENCE_COMPONENT_HELP[k]}</p>
            </li>
          );
        })}
      </ul>
      <p className="flex items-start gap-1.5 text-xs text-ink-mute">
        <Info size={13} aria-hidden className="mt-0.5 shrink-0" />
        <span>
          Heuristic ranking score, not a calibrated probability. Bands: 0-39 Low, 40-69 Medium, 70-100 High (for triage and demonstration only).
          {capped && " With no shared network element the evidence is capped at Low."}
        </span>
      </p>
    </section>
  );
}
