import { VoiceReportComposer } from "../components/reporting/VoiceReportComposer";
import { usePageTitle } from "../hooks/usePageTitle";

export default function ReportPage() {
  usePageTitle("Voice report");
  return (
    <>
      <div className="mx-auto max-w-3xl text-center">
        <p className="kicker text-water-700">Citizen voice report</p>
        <h1>Speak up about waterlogging near you</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Waterlogging, a blocked drain or an overflowing inlet? Say it in your own words, in English, ಕನ್ನಡ or हिन्दी. You check and confirm everything before it is saved.
        </p>
      </div>
      <VoiceReportComposer />
    </>
  );
}
