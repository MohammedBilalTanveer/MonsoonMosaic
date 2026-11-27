import type { Category, EvidenceLevel, FindingStatus, PriorityLabel, ReportStatus } from "../types/api";

export const CATEGORY_LABELS: Record<Category, string> = {
  waterlogging: "Waterlogging",
  blocked_inlet: "Blocked inlet",
  overflow: "Overflow",
  slow_drainage: "Slow drainage",
  other: "Other / unsure",
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  new: "New",
  triaged: "Triaged",
  needs_inspection: "Needs inspection",
  verified: "Verified",
  rejected: "Rejected",
  resolved: "Resolved",
};

export const FINDING_STATUS_LABELS: Record<FindingStatus, string> = {
  new: "Unreviewed",
  needs_inspection: "Needs inspection",
  verified: "Verified",
  rejected: "Rejected",
  resolved: "Resolved",
};

export const SEVERITY_LABELS: Record<number, string> = {
  1: "1 - Minor",
  2: "2 - Noticeable",
  3: "3 - Partly obstructed",
  4: "4 - Significant",
  5: "5 - Severe / danger",
};

export const SYMPTOM_LABELS: Record<string, string> = {
  standing_water: "Standing water",
  road_flooded: "Road flooded",
  slow_drainage: "Slow drainage",
  blocked_drain: "Blocked drain",
  overflowing_inlet: "Overflowing inlet",
  unsafe_passage: "Unsafe passage",
  repeated: "Repeated",
  after_rain: "After rain",
};

export const EVIDENCE_COMPONENT_LABELS: Record<string, string> = {
  report_coverage: "Report coverage",
  spatial_cohesion: "Spatial cohesion",
  temporal_cohesion: "Temporal cohesion",
  symptom_agreement: "Symptom agreement",
  network_plausibility: "Network plausibility",
  data_quality: "Location / extraction quality",
};

export const EVIDENCE_COMPONENT_HELP: Record<string, string> = {
  report_coverage: "How many distinct report-matched nodes share the candidate segment downstream.",
  spatial_cohesion: "How close the linked reports are to each other.",
  temporal_cohesion: "How tightly grouped the reports are in time.",
  symptom_agreement: "How consistently reports describe compatible drainage symptoms.",
  network_plausibility: "Synthetic condition, capacity pressure and hop distance of the candidate.",
  data_quality: "Usable locations and clearly extracted details.",
};

export const LANGUAGES = [
  { value: "en-IN", label: "English" },
  { value: "kn-IN", label: "ಕನ್ನಡ" },
  { value: "hi-IN", label: "हिन्दी" },
  { value: "other", label: "Other" },
];

export const label = <T extends string>(map: Record<T, string>, key: T | string): string =>
  (map as Record<string, string>)[key] ?? key.replace(/_/g, " ");

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function relativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "never";
  const diff = Math.max(0, now - new Date(iso).getTime());
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function formatTimeRange(startIso: string, endIso: string): string {
  const hours = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 3600000;
  const span = hours < 1 ? "under 1 h" : `${hours.toFixed(1)} h`;
  return `${formatDateTime(startIso)} - ${formatDateTime(endIso)} (${span})`;
}

export const pct = (v: number): string => `${Math.round(v * 100)}%`;

export const evidenceTone = (level: EvidenceLevel): string =>
  level === "high" ? "text-ok-700 bg-ok-50 border-ok-500/40" : level === "medium" ? "text-attn-700 bg-attn-50 border-attn-500/40" : "text-ink-soft bg-surface-alt border-surface-line";

export const priorityTone = (label: PriorityLabel): string =>
  label === "Urgent review"
    ? "text-alert-700 bg-alert-50 border-alert-500/40"
    : label === "High"
      ? "text-attn-700 bg-attn-50 border-attn-500/40"
      : label === "Medium"
        ? "text-water-700 bg-water-50 border-water-500/40"
        : "text-ink-soft bg-surface-alt border-surface-line";

export const severityColor = (s: number): string =>
  s >= 5 ? "#ff4d6d" : s === 4 ? "#f45b5b" : s === 3 ? "#f5a623" : s === 2 ? "#38bdf8" : "#8aa0b8";

export const findingTitle = (f: { candidate_edge_id: string | null; candidate_node_id: string | null }): string =>
  f.candidate_edge_id ? `Pipe ${f.candidate_edge_id}` : f.candidate_node_id ? `Node ${f.candidate_node_id}` : "No shared segment";

export const TASK_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Hours between two ISO timestamps, signed (b - a). */
export const hoursBetween = (a: string, b: string): number => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
