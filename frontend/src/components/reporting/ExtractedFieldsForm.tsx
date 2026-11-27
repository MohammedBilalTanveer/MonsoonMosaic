import { Cpu } from "lucide-react";
import type { Category, ExtractResponse } from "../../types/api";
import { CATEGORY_LABELS, SEVERITY_LABELS, SYMPTOM_LABELS, pct } from "../../utils/formatters";

export interface DraftFields {
  category: Category;
  severity: number;
  symptoms: string[];
}

interface Props {
  fields: DraftFields;
  onChange: (patch: Partial<DraftFields>) => void;
  extraction: ExtractResponse | undefined;
  extracting: boolean;
  hasText: boolean;
}

const ALL_SYMPTOMS = Object.keys(SYMPTOM_LABELS);

export function ExtractedFieldsForm({ fields, onChange, extraction, extracting, hasText }: Props) {
  const needs = new Set(extraction?.needs_confirmation ?? []);
  const toggle = (s: string) =>
    onChange({ symptoms: fields.symptoms.includes(s) ? fields.symptoms.filter((x) => x !== s) : [...fields.symptoms, s] });

  return (
    <section aria-labelledby="extract-heading" className="card-pad space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="extract-heading">Check the details</h2>
          <p className="text-sm text-ink-soft">Suggested from your text. Change anything that is wrong.</p>
        </div>
        <span className="badge border-surface-line bg-surface-alt text-ink-soft" title="Local keyword and phrase matching. No AI model is used.">
          <Cpu size={12} aria-hidden /> Rule-based suggestion
        </span>
      </div>

      {!hasText && <p className="rounded-lg bg-surface-alt p-3 text-sm text-ink-soft">Details will be suggested as soon as you add some text.</p>}
      {hasText && extraction && (
        <p className="text-xs text-ink-mute" aria-live="polite">
          {extracting ? "Updating suggestion..." : <>Match confidence {pct(extraction.confidence)} (a review aid, not a probability).</>}
        </p>
      )}
      {extraction && extraction.notes.length > 0 && hasText && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-soft">
          {extraction.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className="field-label">
            Issue type {needs.has("category") && hasText && <span className="ml-1 font-normal normal-case text-attn-700">(please confirm)</span>}
          </label>
          <select id="category" className="field" value={fields.category} onChange={(e) => onChange({ category: e.target.value as Category })}>
            {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="severity" className="field-label">Severity (prototype scale)</label>
          <select id="severity" className="field" value={fields.severity} onChange={(e) => onChange({ severity: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]}</option>)}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="field-label">What you can see</legend>
        <div className="flex flex-wrap gap-2">
          {ALL_SYMPTOMS.map((s) => (
            <label key={s} className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-water-500 ${fields.symptoms.includes(s) ? "border-water-600 bg-water-50 text-water-700" : "border-surface-line bg-surface-raised text-ink-soft"}`}>
              <input type="checkbox" className="h-3.5 w-3.5 accent-water-600" checked={fields.symptoms.includes(s)} onChange={() => toggle(s)} />
              {SYMPTOM_LABELS[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-ink-mute">Severity levels are prototype categories, not an official standard. Nothing here triggers an emergency alert.</p>
    </section>
  );
}
