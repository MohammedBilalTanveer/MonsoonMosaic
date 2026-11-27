import { CheckCircle2, FlaskConical, Loader2, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";
import { useApp } from "../app/AppContext";
import { SimulatedTag } from "../components/common/Badges";
import { QueryBoundary } from "../components/common/States";
import { useHealth } from "../hooks/useData";
import { usePageTitle } from "../hooks/usePageTitle";
import { invalidateAll } from "../hooks/useQuery";
import { demoApi } from "../services/api";
import { ApiError } from "../services/apiClient";

const METHOD = [
  "Voice or typed reports become editable structured reports. Extraction uses local keyword rules; no AI model is involved and you can correct every field.",
  "Nearby reports are grouped using spatial distance, time window and symptom/category compatibility (connected components of a similarity graph).",
  "A directed graph of the drainage network is searched for a downstream segment shared by several report locations, which becomes a candidate inspection point.",
  "Evidence scores (0-100) are heuristic rankings built from six visible components. They are not confirmed probabilities.",
  "Inspection priority is a separate rule that also weighs severity, number of reports, recency and the catchment served.",
  "All suspected infrastructure causes require field verification. The demo network and all incident data are simulated.",
];

export default function AboutPage() {
  usePageTitle("Settings / About");
  const health = useHealth();
  const { notify, clearSelection } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);

  const reset = async () => {
    setResetting(true);
    try {
      const r = await demoApi.reset();
      clearSelection();
      invalidateAll();
      notify(`Demo data restored (${r.reports} simulated reports)`);
      setConfirming(false);
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Reset failed", "error");
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <div>
        <h1 className="flex flex-wrap items-center gap-2">Settings / About <SimulatedTag /></h1>
        <p className="text-sm text-ink-soft">MonsoonMosaic: every voice reveals a hidden signal. Voice-first civic drainage intelligence prototype.</p>
      </div>

      <section aria-labelledby="meth-h" className="card-pad space-y-3">
        <h2 id="meth-h">Methodology</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-soft">{METHOD.map((m) => <li key={m}>{m}</li>)}</ol>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="voice-h" className="card-pad space-y-2 text-sm text-ink-soft">
          <h2 id="voice-h">Voice input, accurately described</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>The report box accepts text typed by <strong>Wispr Flow</strong> or any device-level dictation tool while it is focused. This is compatibility with dictated text, <strong>not</strong> an embedded Wispr Flow API or SDK.</li>
            <li>A browser microphone button is an optional fallback that appears only where the browser supports speech recognition. It asks for the microphone only after you click.</li>
            <li>Audio is never recorded or stored by this app. The transcript is always editable and is never submitted automatically.</li>
            <li>Typing always works, with or without any voice tool.</li>
          </ul>
        </section>

        <section aria-labelledby="status-h" className="card-pad space-y-3 text-sm">
          <h2 id="status-h">System status</h2>
          <QueryBoundary {...health} onRetry={health.refetch} rows={3}>
            {(h) => (
              <ul className="space-y-1.5 text-ink-soft">
                <li className="flex items-center gap-2">{h.database === "ok" ? <CheckCircle2 size={15} aria-hidden className="text-ok-500" /> : <XCircle size={15} aria-hidden className="text-alert-500" />} API and database: {h.database}</li>
                <li className="flex items-center gap-2"><FlaskConical size={15} aria-hidden className="text-attn-500" /> {h.optional_ai_message}</li>
                <li>Core features need no API key. Optional AI explanation is disabled by default and never required.</li>
                <li>Demo data present: {h.demo_data ? "yes (simulated)" : "no"}</li>
              </ul>
            )}
          </QueryBoundary>
        </section>
      </div>

      <section aria-labelledby="demo-h" className="card-pad space-y-3">
        <h2 id="demo-h">Demo controls <span className="badge ml-2 border-attn-500/50 bg-attn-50 text-attn-700">Prototype only</span></h2>
        <p className="text-sm text-ink-soft">Load demo data / reset demo restores the bundled synthetic scenario (18 simulated reports and the synthetic drainage network). Reports you added and any review decisions are removed. Nothing outside this app&apos;s own database is touched and no external service is called.</p>
        {!confirming ? (
          <button type="button" className="btn-danger" onClick={() => setConfirming(true)}><RotateCcw size={14} aria-hidden /> Load demo data / Reset demo</button>
        ) : (
          <div role="alertdialog" aria-label="Confirm demo reset" className="flex flex-wrap items-center gap-3 rounded-lg border border-alert-500/40 bg-alert-50 p-3 text-sm text-alert-700">
            <span>Replace all current reports and reviews with the simulated demo scenario?</span>
            <button type="button" className="btn-danger btn-sm" onClick={() => void reset()} disabled={resetting}>{resetting && <Loader2 size={12} className="animate-spin" aria-hidden />} Yes, reset</button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        )}
      </section>

      <section aria-labelledby="lim-h" className="card-pad space-y-2 text-sm text-ink-soft">
        <h2 id="lim-h">Limits and safeguards</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Not a flood forecast and not a hydraulic model. The 3D scene is an illustrative visualisation of a synthetic graph.</li>
          <li>Clustering thresholds (radius, time window, hop limit, snap distance) are prototype parameters, not validated values.</li>
          <li>Risks in real use: inaccurate locations, duplicate or misleading reports, incomplete infrastructure maps and false correlations. Mitigations: confirmation before saving, evidence traceability, human verification and visible uncertainty labels.</li>
          <li>This is not an emergency channel. If anyone is in danger, contact your local emergency or civic helpline.</li>
          <li>No names, phone numbers or exact home addresses are requested. Landmarks or map points are enough.</li>
        </ul>
      </section>
    </>
  );
}
