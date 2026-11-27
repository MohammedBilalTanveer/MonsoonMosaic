import { HelpCircle } from "lucide-react";
import type { Category, ExtractResponse } from "../../types/api";
import { CATEGORY_LABELS, SYMPTOM_LABELS } from "../../utils/formatters";
import type { DraftFields } from "./ExtractedFieldsForm";

const SEVERITY_ANSWERS: { value: number; text: string }[] = [
  { value: 1, text: "A small puddle" },
  { value: 2, text: "Water on the road, still passable" },
  { value: 3, text: "Ankle-deep, drain partly blocked" },
  { value: 4, text: "Knee-deep or vehicles struggling" },
  { value: 5, text: "Dangerous: someone could get hurt" },
];
const KEY_SYMPTOMS = ["blocked_drain", "overflowing_inlet", "slow_drainage", "road_flooded"];

interface Props {
  extraction: ExtractResponse | undefined;
  fields: DraftFields;
  onChange: (patch: Partial<DraftFields>) => void;
  hasPoint: boolean;
  onAskLocation: () => void;
}

/** Follow-up questions generated from what the local extraction could not establish. */
export function FollowUpQuestions({ extraction, fields, onChange, hasPoint, onAskLocation }: Props) {
  const needs = new Set(extraction?.needs_confirmation ?? []);
  const questions: { id: string; q: string; body: React.ReactNode }[] = [];

  if (needs.has("severity")) {
    questions.push({
      id: "severity",
      q: "How bad is it right now?",
      body: (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="How bad is it right now?">
          {SEVERITY_ANSWERS.map((a) => (
            <button key={a.value} type="button" role="radio" aria-checked={fields.severity === a.value} onClick={() => onChange({ severity: a.value })}
              className={`rounded-lg border px-2.5 py-1.5 text-xs ${fields.severity === a.value ? "border-water-500/70 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft hover:text-ink"}`}>
              {a.text}
            </button>
          ))}
        </div>
      ),
    });
  }
  if (needs.has("category")) {
    questions.push({
      id: "category",
      q: "Which best describes the problem?",
      body: (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Which best describes the problem?">
          {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={fields.category === c} onClick={() => onChange({ category: c })}
              className={`rounded-lg border px-2.5 py-1.5 text-xs ${fields.category === c ? "border-water-500/70 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft hover:text-ink"}`}>
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      ),
    });
  }
  if (!fields.symptoms.some((s) => KEY_SYMPTOMS.includes(s))) {
    questions.push({
      id: "drain",
      q: "What is the drain doing?",
      body: (
        <div className="flex flex-wrap gap-1.5">
          {KEY_SYMPTOMS.map((s) => {
            const on = fields.symptoms.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => onChange({ symptoms: on ? fields.symptoms.filter((x) => x !== s) : [...fields.symptoms, s] })}
                className={`rounded-lg border px-2.5 py-1.5 text-xs ${on ? "border-water-500/70 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft hover:text-ink"}`}>
                {SYMPTOM_LABELS[s]}
              </button>
            );
          })}
        </div>
      ),
    });
  }
  if (needs.has("location") && !hasPoint) {
    questions.push({
      id: "location",
      q: "Where exactly is it?",
      body: <button type="button" className="btn-secondary btn-sm" onClick={onAskLocation}>Name a landmark or tap the map</button>,
    });
  }

  if (questions.length === 0) return null;
  return (
    <section aria-labelledby="fu-h" className="card-pad space-y-3 border-water-500/30">
      <h2 id="fu-h" className="flex items-center gap-2"><HelpCircle size={16} aria-hidden className="text-water-500" /> A few quick questions</h2>
      <p className="text-xs text-ink-mute">Asked because your description did not say. Answers update the fields below.</p>
      <ol className="space-y-3">
        {questions.map((q) => (
          <li key={q.id} className="space-y-1.5">
            <p className="text-sm font-medium">{q.q}</p>
            {q.body}
          </li>
        ))}
      </ol>
    </section>
  );
}
