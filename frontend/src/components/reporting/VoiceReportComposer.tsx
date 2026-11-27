import { ArrowLeft, ArrowRight, CheckCircle2, Database, Loader2, Map as MapIcon, PhoneCall, Play, Send, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../../app/AppContext";
import { invalidateAll } from "../../hooks/useQuery";
import { useNetwork } from "../../hooks/useData";
import { analysisApi, reportApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { Category, ExtractResponse, Report } from "../../types/api";
import { CATEGORY_LABELS, LANGUAGES, SEVERITY_LABELS, SYMPTOM_LABELS, formatDateTime, label, pct } from "../../utils/formatters";
import { nearestNode } from "../../utils/mapCoordinates";
import { QueryBoundary } from "../common/States";
import { ExtractedFieldsForm, type DraftFields } from "./ExtractedFieldsForm";
import { FollowUpQuestions } from "./FollowUpQuestions";
import { LocationPicker } from "./LocationPicker";
import { TranscriptEditor } from "./TranscriptEditor";

const DEBOUNCE_MS = 450;
type Step = "speak" | "review" | "confirm";
const STEPS: { id: Step; label: string }[] = [
  { id: "speak", label: "Speak" },
  { id: "review", label: "Check details" },
  { id: "confirm", label: "Confirm" },
];

export function VoiceReportComposer() {
  const net = useNetwork();
  const navigate = useNavigate();
  const { notify, select } = useApp();
  const [step, setStep] = useState<Step>("speak");
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [otherLanguage, setOtherLanguage] = useState("");
  const [fields, setFields] = useState<DraftFields>({ category: "other", severity: 2, symptoms: [] });
  const touched = useRef({ category: false, severity: false, symptoms: false });
  const [label_, setLabel] = useState("");
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [extraction, setExtraction] = useState<ExtractResponse>();
  const [extracting, setExtracting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Report | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const landmarkRef = useRef<HTMLDivElement>(null);

  const langCode = language === "other" ? otherLanguage.trim() || "other" : language;
  const micLang = language === "other" ? otherLanguage.trim() || navigator.language || "en-IN" : language;
  const hasText = transcript.trim().length >= 3;

  // Debounced local extraction (rule-based, no AI). Fields the user already edited are never overwritten.
  useEffect(() => {
    if (!hasText) {
      setExtraction(undefined);
      return;
    }
    const controller = new AbortController();
    setExtracting(true);
    const timer = setTimeout(() => {
      reportApi
        .extract(transcript, langCode, label_, controller.signal)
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
  }, [transcript, langCode, label_, hasText]);

  const patchFields = (patch: Partial<DraftFields>) => {
    if (patch.category) touched.current.category = true;
    if (patch.severity) touched.current.severity = true;
    if (patch.symptoms) touched.current.symptoms = true;
    setFields((f) => ({ ...f, ...patch }));
    setConfirmed(false);
  };

  const reset = () => {
    setTranscript(""); setLabel(""); setPoint(null); setExtraction(undefined); setError(null); setConfirmed(false);
    setFields({ category: "other", severity: 2, symptoms: [] });
    touched.current = { category: false, severity: false, symptoms: false };
    setSubmitted(null);
    setStep("speak");
  };

  const submit = async () => {
    if (!hasText || !confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await reportApi.create({
        raw_transcript: transcript.trim(),
        language: langCode,
        category: fields.category as Category,
        severity: fields.severity,
        symptoms: fields.symptoms,
        location_label: label_.trim(),
        x: point?.x ?? null,
        y: point?.y ?? null,
        location_source: point ? "map_selection" : "manual",
      });
      setSubmitted(created);
      invalidateAll();
      notify(`Report ${created.id} saved`);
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
  const near = point && net.data ? nearestNode(point.x, point.y, net.data.nodes) : null;
  const langLabel = LANGUAGES.find((l) => l.value === language)?.label ?? langCode;

  if (submitted) {
    return (
      <div role="status" className="card fade-up mx-auto max-w-3xl space-y-5 p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-full border border-ok-500/50 bg-ok-50 text-ok-700"><CheckCircle2 size={26} aria-hidden /></span>
          <div>
            <p className="kicker text-ok-700">Report received</p>
            <h2 className="text-xl">Thank you. Your report is {submitted.id}.</h2>
          </div>
        </div>
        <dl className="grid gap-x-4 gap-y-1.5 rounded-lg border border-surface-line bg-surface-raised/50 p-3 text-sm sm:grid-cols-[9rem_1fr]">
          <dt className="text-ink-mute">Stored</dt><dd className="flex items-center gap-1.5"><Database size={14} aria-hidden className="text-ok-500" /> Saved to the database at {formatDateTime(submitted.created_at)}</dd>
          <dt className="text-ink-mute">Status</dt><dd>{submitted.has_location ? "New, waiting for triage" : "New, marked Needs review (no map point)"}</dd>
          <dt className="text-ink-mute">Issue</dt><dd>{CATEGORY_LABELS[submitted.category]} · severity {submitted.severity}</dd>
          <dt className="text-ink-mute">Location</dt><dd>{submitted.location_label || "-"}{submitted.has_location ? ` (map ${submitted.x}, ${submitted.y})` : ""}</dd>
        </dl>
        <p className="text-sm text-ink-soft">Your report is one signal. Run the analysis to see whether it connects with nearby reports into a shared pattern.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={runAnalysis} disabled={analysing}>
            {analysing ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Play size={16} aria-hidden />} Run analysis
          </button>
          {submitted.has_location && (
            <button type="button" className="btn-secondary" onClick={() => { select({ reportId: submitted.id }, true); navigate("/"); }}><MapIcon size={15} aria-hidden /> See it on the map</button>
          )}
          <Link className="btn-secondary" to="/patterns">Open Pattern Discovery</Link>
          <button type="button" className="btn-ghost" onClick={reset}>Report another issue</button>
        </div>
      </div>
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap items-center gap-2 text-xs" aria-label="Report steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2">
            <span aria-current={step === s.id ? "step" : undefined}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 ${step === s.id ? "border-water-500/70 bg-water-50 text-water-700" : i < stepIndex ? "border-ok-500/40 text-ok-700" : "border-surface-line text-ink-mute"}`}>
              <span className="font-semibold">{i + 1}</span> {s.label}
            </span>
            {i < STEPS.length - 1 && <span aria-hidden className="h-px w-6 bg-surface-line" />}
          </li>
        ))}
      </ol>

      {step === "speak" && (
        <div className="card mx-auto max-w-3xl space-y-5 p-5 lg:p-7">
          <TranscriptEditor transcript={transcript} onTranscript={(t) => { setTranscript(t); setConfirmed(false); }} language={language} onLanguage={setLanguage}
            otherLanguage={otherLanguage} onOtherLanguage={setOtherLanguage} micLang={micLang} />
          {hasText && (
            <div className="fade-up flex flex-wrap items-center gap-2 rounded-lg border border-surface-line bg-surface-deep p-3 text-xs" aria-live="polite">
              <Sparkles size={14} aria-hidden className="text-water-500" />
              <span className="text-ink-mute">{extracting ? "Reading your words…" : "Understood so far:"}</span>
              {extraction && (
                <>
                  <span className="chip">{CATEGORY_LABELS[fields.category]}</span>
                  <span className="chip">Severity {fields.severity}</span>
                  {extraction.location_phrase && <span className="chip">“{extraction.location_phrase}”</span>}
                  <span className="text-ink-mute">· rule-based, no AI · match confidence {pct(extraction.confidence)}</span>
                </>
              )}
            </div>
          )}
          <div className="flex justify-end">
            <button type="button" className="btn-accent px-5" disabled={!hasText} onClick={() => setStep("review")}>Continue <ArrowRight size={16} aria-hidden /></button>
          </div>
        </div>
      )}

      {step === "review" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="space-y-4">
            <blockquote lang={micLang} className="card-pad text-sm italic text-ink-soft">“{transcript.trim()}” <button type="button" className="ml-1 not-italic text-water-700 underline-offset-2 hover:underline" onClick={() => setStep("speak")}>Edit</button></blockquote>
            <FollowUpQuestions extraction={extraction} fields={fields} onChange={patchFields} hasPoint={Boolean(point)}
              onAskLocation={() => { landmarkRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); landmarkRef.current?.querySelector("input")?.focus(); }} />
            <ExtractedFieldsForm fields={fields} onChange={patchFields} extraction={extraction} extracting={extracting} hasText={hasText} />
          </div>
          <div ref={landmarkRef} className="space-y-4">
            <QueryBoundary {...net} onRetry={net.refetch}>
              {(network) => <LocationPicker network={network} label={label_} onLabel={(s) => { setLabel(s); setConfirmed(false); }} point={point} onPoint={(p) => { setPoint(p); setConfirmed(false); }} suggestion={suggestion} />}
            </QueryBoundary>
            <div className="flex justify-between gap-2">
              <button type="button" className="btn-ghost" onClick={() => setStep("speak")}><ArrowLeft size={16} aria-hidden /> Back</button>
              <button type="button" className="btn-accent px-5" onClick={() => setStep("confirm")}>Review and confirm <ArrowRight size={16} aria-hidden /></button>
            </div>
          </div>
        </div>
      )}

      {step === "confirm" && (
        <div className="card mx-auto max-w-3xl space-y-4 p-5 lg:p-6">
          <h2 className="text-lg">Confirm your report</h2>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[9rem_1fr]">
            <dt className="text-ink-mute">Your words</dt><dd lang={micLang} className="italic">“{transcript.trim()}”</dd>
            <dt className="text-ink-mute">Language</dt><dd>{langLabel}</dd>
            <dt className="text-ink-mute">Issue type</dt><dd>{CATEGORY_LABELS[fields.category]}</dd>
            <dt className="text-ink-mute">Severity</dt><dd>{SEVERITY_LABELS[fields.severity]}</dd>
            <dt className="text-ink-mute">What you see</dt><dd>{fields.symptoms.map((s) => label(SYMPTOM_LABELS, s)).join(", ") || "-"}</dd>
            <dt className="text-ink-mute">Landmark</dt><dd>{label_.trim() || "-"}</dd>
            <dt className="text-ink-mute">Map point</dt>
            <dd>{point ? <>({point.x}, {point.y}) on the synthetic map{near && <span className="text-ink-soft"> · near {near.node.id} {near.node.label}, ~{Math.round(near.distance)} m</span>}</> : <span className="text-attn-700">None. The report will be saved but marked Needs review and left out of location patterns.</span>}</dd>
          </dl>
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-surface-line bg-surface-raised/50 p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sky-500" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I confirm these details describe what I saw. I understand this prototype uses synthetic map data and is not an emergency channel.</span>
          </label>
          {error && <p role="alert" className="rounded-lg border border-alert-500/40 bg-alert-50 p-2 text-sm text-alert-700">{error}</p>}
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className="btn-ghost" onClick={() => setStep("review")}><ArrowLeft size={16} aria-hidden /> Edit details</button>
            <button type="button" className="btn-accent px-5" onClick={submit} disabled={!confirmed || submitting}>
              {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />} Submit report
            </button>
          </div>
          <p className="flex items-start gap-2 text-xs text-ink-soft">
            <PhoneCall size={14} aria-hidden className="mt-0.5 shrink-0 text-alert-500" />
            <span>If anyone is in danger, contact your local emergency or civic helpline. This prototype does not dispatch anyone.</span>
          </p>
        </div>
      )}
    </div>
  );
}
