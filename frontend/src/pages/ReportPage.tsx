import { VoiceReportComposer } from "../components/reporting/VoiceReportComposer";
import { usePageTitle } from "../hooks/usePageTitle";

export default function ReportPage() {
  usePageTitle("Report an issue");
  return (
    <>
      <div>
        <h1>Report an issue</h1>
        <p className="text-sm text-ink-soft">
          Waterlogging, a blocked drain or an overflowing inlet? Say it in your own words. You review everything before it is saved.
        </p>
      </div>
      <VoiceReportComposer />
    </>
  );
}
