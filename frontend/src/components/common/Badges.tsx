import {
  AlertOctagon, AlertTriangle, CheckCircle2, CircleDot, ClipboardCheck, FlaskConical, HelpCircle, Search, XCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Category, Condition, EvidenceLevel, FindingStatus, PriorityLabel, ReportStatus } from "../../types/api";
import {
  CATEGORY_LABELS, FINDING_STATUS_LABELS, REPORT_STATUS_LABELS, evidenceTone, priorityTone, severityColor,
} from "../../utils/formatters";

// Status is always icon + text, never colour alone.
const STATUS_STYLE: Record<string, { tone: string; icon: ReactNode }> = {
  new: { tone: "bg-surface-alt text-ink-soft border-surface-line", icon: <CircleDot size={12} aria-hidden /> },
  triaged: { tone: "bg-water-50 text-water-700 border-water-500/40", icon: <ClipboardCheck size={12} aria-hidden /> },
  needs_inspection: { tone: "bg-attn-50 text-attn-700 border-attn-500/40", icon: <Search size={12} aria-hidden /> },
  verified: { tone: "bg-ok-50 text-ok-700 border-ok-500/40", icon: <CheckCircle2 size={12} aria-hidden /> },
  rejected: { tone: "bg-alert-50 text-alert-700 border-alert-500/40", icon: <XCircle size={12} aria-hidden /> },
  resolved: { tone: "bg-ok-50 text-ok-700 border-ok-500/40", icon: <CheckCircle2 size={12} aria-hidden /> },
};

export function StatusBadge({ status, finding = false }: { status: ReportStatus | FindingStatus; finding?: boolean }) {
  const style = STATUS_STYLE[status];
  const text = finding
    ? FINDING_STATUS_LABELS[status as FindingStatus]
    : REPORT_STATUS_LABELS[status as ReportStatus];
  return (
    <span className={`badge ${style.tone}`}>
      {style.icon}
      {text}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: number }) {
  return (
    <span className="badge border-surface-line bg-surface-raised text-ink">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: severityColor(severity) }} />
      Severity {severity}
    </span>
  );
}

export function CategoryBadge({ category }: { category: Category }) {
  return <span className="badge border-water-500/30 bg-water-50 text-water-700">{CATEGORY_LABELS[category]}</span>;
}

export function EvidenceBadge({ level, score }: { level: EvidenceLevel; score: number }) {
  const Icon = level === "high" ? CheckCircle2 : level === "medium" ? AlertTriangle : HelpCircle;
  return (
    <span className={`badge ${evidenceTone(level)}`} title="Heuristic ranking score, not a probability">
      <Icon size={12} aria-hidden />
      {level[0].toUpperCase() + level.slice(1)} evidence · {score}
    </span>
  );
}

export function PriorityBadge({ label }: { label: PriorityLabel }) {
  const Icon = label === "Urgent review" ? AlertOctagon : label === "High" ? AlertTriangle : CircleDot;
  return (
    <span className={`badge ${priorityTone(label)}`}>
      <Icon size={12} aria-hidden />
      {label}
    </span>
  );
}

export const CONDITION_LABELS: Record<Condition, string> = {
  normal: "Normal",
  constrained: "Constrained",
  suspected_blocked: "Suspected blocked",
};

export function ConditionBadge({ condition }: { condition: Condition }) {
  const tone =
    condition === "suspected_blocked"
      ? "bg-alert-50 text-alert-700 border-alert-500/40"
      : condition === "constrained"
        ? "bg-attn-50 text-attn-700 border-attn-500/40"
        : "bg-water-50 text-water-700 border-water-500/30";
  const Icon = condition === "suspected_blocked" ? AlertOctagon : condition === "constrained" ? AlertTriangle : CheckCircle2;
  return (
    <span className={`badge ${tone}`}>
      <Icon size={12} aria-hidden />
      {CONDITION_LABELS[condition]}
    </span>
  );
}

export function SimulatedTag({ className = "" }: { className?: string }) {
  return (
    <span className={`badge border-attn-500/50 bg-attn-50 text-attn-700 ${className}`} title="All reports and network values in this demo are synthetic">
      <FlaskConical size={12} aria-hidden />
      SIMULATED DATA
    </span>
  );
}

export function FieldVerificationNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 rounded-lg border border-attn-500/40 bg-attn-50 p-3 text-xs text-attn-700 ${className}`}>
      <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>
        <strong>Unverified hypothesis.</strong> A suspected bottleneck is a candidate inspection point, not a confirmed
        blockage. A field inspection is needed before a civic team treats a suspected cause as fact.
      </span>
    </p>
  );
}
