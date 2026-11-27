import { CheckCircle2, Loader2, PhoneCall, Send } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { invalidateAll } from "../../hooks/useQuery";
import { useNetwork } from "../../hooks/useData";
import { analysisApi, reportApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { Category, ExtractResponse, Report } from "../../types/api";
import { QueryBoundary } from "../common/States";
import { ExtractedFieldsForm, type DraftFields } from "./ExtractedFieldsForm";
import { LocationPicker } from "./LocationPicker";
import { TranscriptEditor } from "./TranscriptEditor";

const DEBOUNCE_MS = 450;

export function VoiceReportComposer() {
  const net = useNetwork();
  const { notify, select } = useApp();
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [otherLanguage, setOtherLanguage] = useState("");
  const [fields, setFields] = useState<DraftFields>({ category: "other", severity: 2, symptoms: [] });
  const touched = useRef({ category: false, severity: false, symptoms: false });
  const [label, setLabel] = useState("");
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [extraction, setExtraction] = useState<ExtractResponse>();
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Report | null>(null);
  const [analysing, setAnalysing] = useState(false);

  const langCode = language === "other" ? otherLanguage.trim() || "other" : language;
  const micLang = language === "other" ? otherLanguage.trim() || navigator.language || "en-IN" : language;
  const hasText = transcript.trim().length >= 3;

  // Debounced local extraction. Fields the user already edited are never overwritten.
  useEffect(() => {
    if (!hasText) {
      setExtraction(undefined);
      return;
    }
    const controller = new AbortController();
    setExtracting(true);
    const timer = setTimeout(() => {
      reportApi
        .extract(transcript, langCode, label, controller.signal)
        .then((r) => {
          setExtraction(r);
          setFields((f) => ({
            category: touched.current.category ? f.category : r.category,
            severity: touched.current.severity ? f.severity : r.severity,
            symptoms: touched.current.symptoms ? f.symptoms : r.symptoms,
          }));
        })
        .catch(() => undefined) // extraction is a convenience; manual entry keeps working
        .finally(() => !controller.signal.aborted && setExtracting(false));
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [transcript, langCode, label, hasText]);

  const patchFields = (patch: Partial<DraftFields>) => {
    if (patch.category) touched.current.category = true;
    if (patch.severity) touched.current.severity = true;
    if (patch.symptoms) touched.current.symptoms = true;
    setFields((f) => ({ ...f, ...patch }));
  };

  const reset = () => {
    setTranscript(""); setLabel(""); setPoint(null); setExtraction(undefined); setError(null);
    setFields({ category: "other", severity: 2, symptoms: [] });
    touched.current = { category: false, severity: false, symptoms: false };
    setSubmitted(null);
  };

  const submit = async () => {
    if (!hasText) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await reportApi.create({
        raw_transcript: transcript.trim(),
        language: langCode,
        category: fields.category as Category,
        severity: fields.severity,
        symptoms: fields.symptoms,
        location_label: label.trim(),
        x: point?.x ?? null,
        y: point?.y ?? null,
        location_source: point ? "map_selection" : "manual",
      });
      setSubmitted(created);
      invalidateAll();
      notify(`Report ${created.id} received`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not submit the report.");
    } finally {
      setSubmitting(false);
    }
  };

  const runAnalysis = async () => {
    setAnalysing(true);
    try {
      await analysisApi.run();
      invalidateAll();
      notify("Analysis refreshed with your report");
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Analysis failed", "error");
    } finally {
      setAnalysing(false);
    }
  };

  const suggestion = useMemo(() => extraction?.location_suggestion ?? null, [extraction]);

  if (submitted) {
    return (
      <div role="status" className="card-pad space-y-4">
        <div className="flex items-center gap-2 text-ok-700">
          <CheckCircle2 size={22} aria-hidden />
          <h2>Report received: {submitted.id}</h2>
        </div>
        <p className="text-sm text-ink-soft">
          Thank you. Your report was saved{submitted.has_location ? "" : ", but it has no location so it is marked Needs review"}.
          Run the analysis to see how it connects with other reports.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={runAnalysis} disabled={analysing}>
            {analysing ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Run analysis
          </button>
          <Link className="btn-secondary" to="/reports" onClick={() => select({ reportId: submitted.id }, true)}>View in incident reports</Link>
          <Link className="btn-secondary" to="/patterns">Open pattern discovery</Link>
          <button type="button" className="btn-secondary" onClick={reset}>Report another issue</button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <TranscriptEditor transcript={transcript} onTranscript={setTranscript} language={language} onLanguage={setLanguage}
          otherLanguage={otherLanguage} onOtherLanguage={setOtherLanguage} micLang={micLang} />
        <ExtractedFieldsForm fields={fields} onChange={patchFields} extraction={extraction} extracting={extracting} hasText={hasText} />
      </div>
      <div className="space-y-4">
        <QueryBoundary {...net} onRetry={net.refetch}>
          {(network) => (
            <LocationPicker network={network} label={label} onLabel={setLabel} point={point} onPoint={setPoint} suggestion={suggestion} />
          )}
        </QueryBoundary>
        <div className="card-pad space-y-3">
          {error && <p role="alert" className="rounded-lg border border-alert-500/40 bg-alert-50 p-2 text-sm text-alert-700">{error}</p>}
          <button type="button" className="btn-primary w-full py-3 text-base" onClick={submit} disabled={!hasText || submitting}>
            {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />} Submit report
          </button>
          {!hasText && <p className="text-center text-xs text-ink-mute">Add your description to enable submit.</p>}
          <p className="flex items-start gap-2 text-xs text-ink-soft">
            <PhoneCall size={14} aria-hidden className="mt-0.5 shrink-0 text-alert-500" />
            <span>This is a prototype, not an emergency channel. If anyone is in danger, contact your local emergency or civic helpline.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
