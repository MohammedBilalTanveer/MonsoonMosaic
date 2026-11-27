import { Component, lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { LoadingState } from "../components/common/States";
import { AppShell } from "../components/layout/AppShell";
import AboutPage from "../pages/AboutPage";
import InspectionsPage from "../pages/InspectionsPage";
import NetworkPage from "../pages/NetworkPage";
import OverviewPage from "../pages/OverviewPage";
import PatternsPage from "../pages/PatternsPage";
import ReportPage from "../pages/ReportPage";
import ReportsPage from "../pages/ReportsPage";
import { AppProvider } from "./AppContext";

const ReplayPage = lazy(() => import("../pages/ReplayPage"));

class RootBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="m-6 max-w-xl space-y-3 rounded-xl border border-alert-500/40 bg-alert-50 p-5 text-alert-700">
        <h1 className="text-lg">Something went wrong</h1>
        <p className="text-sm">{this.state.error.message}</p>
        <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}

function NotFound() {
  return (
    <div className="card-pad space-y-2">
      <h1>Page not found</h1>
      <Link className="btn-primary" to="/">Back to the Command Centre</Link>
    </div>
  );
}

export default function App() {
  return (
    <RootBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<OverviewPage />} />
              <Route path="dashboard" element={<Navigate to="/" replace />} />
              <Route path="replay" element={<Suspense fallback={<LoadingState rows={8} />}><ReplayPage /></Suspense>} />
              <Route path="report" element={<ReportPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="patterns" element={<PatternsPage />} />
              <Route path="network" element={<NetworkPage />} />
              <Route path="inspections" element={<InspectionsPage />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </RootBoundary>
  );
}
