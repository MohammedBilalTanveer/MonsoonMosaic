import { analysisApi, dashboardApi, healthApi, inspectionApi, networkApi, reportApi, scenarioApi } from "../services/api";
import type { ReportFilters } from "../types/api";
import { useQuery } from "./useQuery";

export const useDashboard = () => useQuery((s) => dashboardApi.summary(s));
export const useNetwork = () => useQuery((s) => networkApi.get(s));
export const useAnalysis = () => useQuery((s) => analysisApi.latest(s));
export const useHealth = () => useQuery((s) => healthApi.get(s));
export const useInspections = () => useQuery((s) => inspectionApi.list(s));
export const useInspectionMeta = () => useQuery((s) => inspectionApi.meta(s));
export const useScenarios = () => useQuery((s) => scenarioApi.list(s));
export const useReports = (filters: ReportFilters) =>
  useQuery((s) => reportApi.list(filters, s), [
    filters.status,
    filters.category,
    filters.severity,
    filters.hours,
    filters.search,
  ]);
