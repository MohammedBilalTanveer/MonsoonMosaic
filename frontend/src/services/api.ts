import type {
  AnalysisResult,
  DashboardSummary,
  EdgeDetail,
  ExtractResponse,
  Finding,
  FindingStatus,
  Health,
  Network,
  NodeDetail,
  Report,
  ReportCreate,
  ReportFilters,
  ReportList,
  ReportPatch,
} from "../types/api";
import { request } from "./apiClient";

export const healthApi = {
  get: (signal?: AbortSignal) => request<Health>("/health", { signal }),
};

export const reportApi = {
  list: (filters: ReportFilters = {}, signal?: AbortSignal) => {
    const from =
      filters.hours !== undefined && filters.hours !== ""
        ? new Date(Date.now() - Number(filters.hours) * 3600_000).toISOString()
        : undefined;
    return request<ReportList>("/reports", {
      signal,
      query: {
        status: filters.status,
        category: filters.category,
        severity: filters.severity,
        search: filters.search?.trim(),
        from,
        limit: 500,
      },
    });
  },
  get: (id: string) => request<Report>(`/reports/${encodeURIComponent(id)}`),
  create: (body: ReportCreate) => request<Report>("/reports", { method: "POST", body }),
  patch: (id: string, body: ReportPatch) =>
    request<Report>(`/reports/${encodeURIComponent(id)}`, { method: "PATCH", body }),
  extract: (raw_transcript: string, language: string, location_label?: string, signal?: AbortSignal) =>
    request<ExtractResponse>("/reports/extract", {
      method: "POST",
      body: { raw_transcript, language, location_label: location_label || null },
      signal,
    }),
};

export const analysisApi = {
  latest: (signal?: AbortSignal) => request<AnalysisResult>("/analysis/latest", { signal }),
  run: () => request<AnalysisResult>("/analysis/run", { method: "POST", body: {} }),
  review: (clusterId: string, status: FindingStatus, note: string | null) =>
    request<Finding>(`/clusters/${encodeURIComponent(clusterId)}/review`, {
      method: "PATCH",
      body: { status, note },
    }),
};

export const networkApi = {
  get: (signal?: AbortSignal) => request<Network>("/network", { signal }),
  node: (id: string, signal?: AbortSignal) => request<NodeDetail>(`/network/nodes/${encodeURIComponent(id)}`, { signal }),
  edge: (id: string, signal?: AbortSignal) => request<EdgeDetail>(`/network/edges/${encodeURIComponent(id)}`, { signal }),
};

export const dashboardApi = {
  summary: (signal?: AbortSignal) => request<DashboardSummary>("/dashboard/summary", { signal }),
};

export const demoApi = {
  reset: () => request<{ status: string; reports: number }>("/demo/reset", { method: "POST" }),
};
