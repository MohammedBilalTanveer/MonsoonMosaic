import { AlertCircle } from "lucide-react";
import type { Report } from "../../types/api";
import { formatDateTime, pct } from "../../utils/formatters";
import { CategoryBadge, SeverityBadge, StatusBadge } from "../common/Badges";

interface Props {
  reports: Report[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function ReportTable({ reports, selectedId, onSelect }: Props) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <caption className="sr-only">Incident reports (simulated demo data plus any reports you submitted)</caption>
        <thead className="border-b border-surface-line bg-surface-alt text-xs uppercase tracking-wide text-ink-soft">
          <tr>
            {["ID", "Description", "Category", "Severity", "Location", "Submitted", "Status", "Extraction"].map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id} className={`border-b border-surface-line last:border-0 hover:bg-water-50/50 ${selectedId === r.id ? "bg-water-50" : ""}`}>
              <td className="px-3 py-2 font-mono text-xs">
                <button type="button" className="font-semibold text-water-700 underline-offset-2 hover:underline" onClick={() => onSelect(r.id)} aria-label={`Open report ${r.id}`}>{r.id}</button>
              </td>
              <td className="max-w-xs px-3 py-2"><span className="line-clamp-2" lang={r.language}>{r.raw_transcript}</span></td>
              <td className="px-3 py-2"><CategoryBadge category={r.category} /></td>
              <td className="px-3 py-2"><SeverityBadge severity={r.severity} /></td>
              <td className="px-3 py-2 text-ink-soft">{r.location_label || (r.has_location ? "Map point" : "No location")}</td>
              <td className="whitespace-nowrap px-3 py-2 text-ink-soft">{formatDateTime(r.created_at)}</td>
              <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
              <td className="px-3 py-2">
                {r.needs_review ? (
                  <span className="badge border-attn-500/40 bg-attn-50 text-attn-700"><AlertCircle size={12} aria-hidden /> Needs review</span>
                ) : (
                  <span className="text-xs text-ink-soft">{pct(r.extraction_confidence)} match</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
