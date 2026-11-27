// Mirrors the FastAPI Pydantic schemas (backend/app/schemas). The backend is the source of truth.

export type Category = "waterlogging" | "blocked_inlet" | "overflow" | "slow_drainage" | "other";
export type ReportStatus = "new" | "triaged" | "needs_inspection" | "verified" | "rejected" | "resolved";
export type FindingStatus = "new" | "needs_inspection" | "verified" | "rejected" | "resolved";
export type LocationSource = "manual" | "map_selection" | "seeded" | "gps";
export type EvidenceLevel = "low" | "medium" | "high";
export type Condition = "normal" | "constrained" | "suspected_blocked";
export type NodeType = "junction" | "inlet" | "manhole" | "outfall";
export type PriorityLabel = "Urgent review" | "High" | "Medium" | "Routine review";

export interface Report {
  id: string;
  raw_transcript: string;
  normalized_text: string;
  language: string;
  category: Category;
  severity: number;
  symptoms: string[];
  location_label: string;
  x: number | null;
  y: number | null;
  location_source: LocationSource;
  location_confidence: number;
  extraction_method: "local_rules" | "manual" | "optional_llm";
  extraction_confidence: number;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
  review_note: string | null;
  needs_review: boolean;
  has_location: boolean;
}

export interface ReportList {
  items: Report[];
  total: number;
  limit: number;
  offset: number;
}

export interface ReportCreate {
  raw_transcript: string;
  language: string;
  category?: Category;
  severity?: number;
  symptoms?: string[];
  location_label: string;
  x?: number | null;
  y?: number | null;
  location_source: LocationSource;
}

export interface ReportPatch {
  status?: ReportStatus;
  category?: Category;
  severity?: number;
  review_note?: string | null;
}

export interface ReportFilters {
  status?: ReportStatus | "";
  category?: Category | "";
  severity?: number | "";
  hours?: number | "";
  search?: string;
}

export interface LocationSuggestion {
  label: string;
  node_id: string | null;
  x: number | null;
  y: number | null;
  confidence: number;
  source: "phrase" | "demo_landmark";
}

export interface ExtractResponse {
  normalized_text: string;
  category: Category;
  severity: number;
  symptoms: string[];
  language: string;
  method: string;
  confidence: number;
  location_phrase: string | null;
  location_suggestion: LocationSuggestion | null;
  needs_confirmation: string[];
  notes: string[];
  disclaimer: string;
}

export interface NetworkNode {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  node_type: NodeType;
  elevation_m: number;
  capacity_lps: number;
  sample_flow_lps: number;
  condition: Condition;
  catchment: string;
  report_ids: string[];
}

export interface NetworkEdge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  length_m: number;
  capacity_lps: number;
  sample_flow_lps: number;
  condition: Condition;
  utilisation: number;
}

export interface CityBlock {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height_m: number;
}

export interface Landmark {
  name: string;
  kind: string;
  x: number;
  y: number;
}

export interface WaterFeature {
  name: string;
  kind: "lake" | "canal";
  points: [number, number][];
}

export interface Network {
  area_name: string;
  synthetic: boolean;
  data_label: string;
  flow_direction_note: string;
  simulation_note: string;
  bounds: { min_x: number; max_x: number; min_y: number; max_y: number };
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  catchments: { id: string; name: string; node_ids: string[] }[];
  roads: { name: string; points: [number, number][] }[];
  blocks: CityBlock[];
  landmarks: Landmark[];
  water: WaterFeature[];
}

export interface PriorityFactor {
  name: string;
  value: number;
  weight: number;
  contribution: number;
  detail: string;
}

export interface Priority {
  score: number;
  label: PriorityLabel;
  factors: PriorityFactor[];
  rule: string;
}

export interface ReportMatch {
  report_id: string;
  node_id: string | null;
  snap_distance_m: number | null;
  status: "matched" | "unmatched_to_network" | "no_location";
}

export interface ReportLink {
  report_a: string;
  report_b: string;
  distance_m: number;
  time_gap_hours: number;
  compatibility: string;
}

export interface Finding {
  cluster_id: string;
  signature: string;
  report_ids: string[];
  matched_node_ids: string[];
  report_matches: ReportMatch[];
  links: ReportLink[];
  centroid_x: number;
  centroid_y: number;
  radius_m: number;
  area_label: string;
  start_time: string;
  end_time: string;
  dominant_category: string;
  common_symptoms: string[];
  candidate_edge_id: string | null;
  candidate_node_id: string | null;
  supporting_node_ids: string[];
  candidates: { kind: "edge" | "node"; id: string; supporting_node_ids: string[]; evidence_score: number; mean_hops: number }[];
  evidence_score: number;
  evidence_level: EvidenceLevel;
  evidence_breakdown: Record<string, number>;
  evidence_weights: Record<string, number>;
  evidence_contributions: Record<string, number>;
  upstream_catchment_node_ids: string[];
  downstream_node_ids: string[];
  explanation: string;
  recommended_action: string;
  no_bottleneck_reason: string | null;
  priority: Priority;
  verification_status: FindingStatus;
  review_note: string | null;
  reviewed_at: string | null;
}

export interface IsolatedReport {
  report_id: string;
  reason: "no_compatible_neighbours" | "no_location" | "unmatched_to_network";
  matched_node_id: string | null;
  snap_distance_m: number | null;
  severity: number;
  priority: Priority;
  flagged: boolean;
}

export interface AnalysisResult {
  status: "ok" | "analysis_not_run";
  generated_at: string | null;
  analysis_version: string | null;
  params: Record<string, number>;
  summary: {
    reports_considered: number;
    reports_excluded: number;
    clusters: number;
    with_candidate: number;
    isolated: number;
    unmatched_to_network: number;
    without_location: number;
  } | null;
  clusters: Finding[];
  isolated: IsolatedReport[];
  stale: boolean;
  disclaimer: string;
}

export interface TopCandidate {
  cluster_id: string;
  candidate_edge_id: string | null;
  candidate_node_id: string | null;
  evidence_score: number;
  evidence_level: EvidenceLevel;
  priority_label: PriorityLabel;
  priority_score: number;
  report_count: number;
  area_label: string;
  verification_status: FindingStatus;
}

export interface DashboardSummary {
  kpis: {
    total_reports: number;
    awaiting_review: number;
    active_clusters: number;
    candidate_inspection_points: number;
  };
  category_counts: Record<string, number>;
  status_counts: Record<string, number>;
  severity_counts: Record<string, number>;
  reports_by_day: { date: string; count: number }[];
  recent_reports: Report[];
  top_candidates: TopCandidate[];
  insight: string | null;
  latest_analysis_at: string | null;
  analysis_stale: boolean;
  operations: {
    reports_last_6h: number;
    reports_last_24h: number;
    located_reports: number;
    unclustered_reports: number;
    flagged_individual_reports: number;
    high_evidence_findings: number;
    awaiting_verification: number;
    open_inspections: number;
    completed_inspections: number;
  };
  activity: {
    recent_clusters: ClusterActivity[];
    awaiting_verification: ClusterActivity[];
    latest_decisions: DecisionActivity[];
  };
  data_label: string;
}

export interface ClusterActivity {
  cluster_id: string;
  signature: string;
  candidate_edge_id: string | null;
  candidate_node_id: string | null;
  report_count: number;
  area_label: string;
  end_time: string;
  evidence_score: number;
  evidence_level: EvidenceLevel;
  priority_label: PriorityLabel;
  verification_status: FindingStatus;
}

export interface DecisionActivity {
  kind: "review" | "inspection";
  signature: string;
  cluster_id: string | null;
  task_id: string | null;
  status: string;
  note: string | null;
  updated_at: string;
}

export interface Scenario {
  id: string;
  title: string;
  area: string;
  summary: string;
  report_ids: string[];
  total_steps: number;
  available: boolean;
  synthetic: boolean;
}

export interface ScenarioFrame {
  scenario: Scenario;
  step: number;
  total_steps: number;
  analysed: boolean;
  reports: Report[];
  next_report_id: string | null;
  matches: ReportMatch[];
  analysis: AnalysisResult | null;
  live_cluster_ids: Record<string, string>;
  simulated_time: string | null;
  persisted: boolean;
  note: string;
}

export type TaskStatus = "open" | "assigned" | "in_progress" | "completed" | "cancelled";

export interface InspectionTask {
  id: string;
  finding_signature: string;
  cluster_id_at_creation: string;
  current_cluster_id: string | null;
  candidate_edge_id: string | null;
  candidate_node_id: string | null;
  location_label: string;
  x: number;
  y: number;
  priority_score: number;
  priority_label: PriorityLabel;
  evidence_score: number;
  evidence_level: EvidenceLevel;
  evidence_summary: string;
  supporting_report_ids: string[];
  suggested_action: string;
  status: TaskStatus;
  team: string | null;
  team_is_simulated: boolean;
  notes: string | null;
  review_status: FindingStatus;
  created_at: string;
  updated_at: string;
}

export interface InspectionMeta {
  statuses: TaskStatus[];
  teams: string[];
  note: string;
}

export interface Health {
  status: string;
  database: string;
  optional_ai: string;
  optional_ai_message: string;
  demo_data: boolean;
}

export interface NodeDetail {
  node: NetworkNode;
  incoming_edges: NetworkEdge[];
  outgoing_edges: NetworkEdge[];
  report_ids: string[];
  synthetic: boolean;
}

export interface EdgeDetail {
  edge: NetworkEdge;
  from_node: NetworkNode;
  to_node: NetworkNode;
  upstream_node_ids: string[];
  downstream_node_ids: string[];
  synthetic: boolean;
}
