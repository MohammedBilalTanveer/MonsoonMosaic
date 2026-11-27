import { ArrowRight, ClipboardCheck, GitBranch, Radar, Target, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { Finding, InspectionTask } from "../../types/api";
import { TASK_STATUS_LABELS, findingTitle, hoursBetween } from "../../utils/formatters";

interface StepProps { icon: ReactNode; kicker: string; title: string; detail: string; target: string; tone?: string }

function Step({ icon, kicker, title, detail, target, tone = "text-water-700" }: StepProps) {
  return (
    <a href={`#${target}`} className="group flex min-w-[10.5rem] flex-1 items-start gap-2.5 rounded-lg border border-surface-line bg-surface-raised/50 p-3 transition-colors hover:border-water-500/50">
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-surface-line bg-surface ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="kicker block">{kicker}</span>
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block text-[11px] leading-snug text-ink-mute">{detail}</span>
      </span>
    </a>
  );
}

/** Report → Cluster → Candidate restriction → Network path → Inspection recommendation. */
export function InvestigationFlow({ finding, task }: { finding: Finding; task?: InspectionTask }) {
  const span = hoursBetween(finding.start_time, finding.end_time);
  const steps: StepProps[] = [
    { icon: <Users size={16} aria-hidden />, kicker: "1 · Reports", title: `${finding.report_ids.length} voice reports`, detail: `${finding.matched_node_ids.length} matched to drainage nodes`, target: "inv-reports" },
    { icon: <Radar size={16} aria-hidden />, kicker: "2 · Cluster", title: finding.cluster_id, detail: `${Math.round(finding.radius_m)} m radius · ${span.toFixed(1)} h · ${finding.links.length} links`, target: "inv-cluster", tone: "text-attn-700" },
    { icon: <Target size={16} aria-hidden />, kicker: "3 · Candidate", title: findingTitle(finding), detail: `Evidence ${finding.evidence_score}/100 (heuristic)`, target: "inv-candidate", tone: "text-alert-700" },
    { icon: <GitBranch size={16} aria-hidden />, kicker: "4 · Network path", title: `${finding.upstream_catchment_node_ids.length} up · ${finding.downstream_node_ids.length} down`, detail: "Upstream catchment vs downstream route", target: "inv-network", tone: "text-path-700" },
    { icon: <ClipboardCheck size={16} aria-hidden />, kicker: "5 · Inspection", title: finding.priority.label, detail: task ? `Task ${task.id}: ${TASK_STATUS_LABELS[task.status]}` : "No task yet · needs a human decision", target: "inv-recommend", tone: "text-ok-700" },
  ];
  return (
    <nav aria-label="How this finding was produced" className="card p-3">
      <ol className="flex flex-wrap items-stretch gap-2 lg:flex-nowrap">
        {steps.map((s, i) => (
          <li key={s.kicker} className="flex flex-1 items-center gap-2">
            <Step {...s} />
            {i < steps.length - 1 && <ArrowRight size={14} aria-hidden className="hidden shrink-0 text-ink-mute lg:block" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
