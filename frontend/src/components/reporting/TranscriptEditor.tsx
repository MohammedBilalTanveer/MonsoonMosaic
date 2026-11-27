import { Keyboard, Mic, MicOff, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { useSpeechRecognition } from "../../hooks/useSpeechRecognition";
import { LANGUAGES } from "../../utils/formatters";

export const SAMPLE_SENTENCES = [
  "There is water collecting near the bus stop after the rain, and the drain is barely taking water.",
  "The stormwater inlet outside the school gate is overflowing again and children are avoiding that side.",
  "Temple Street is ankle deep in water and the drain looks choked.",
];

interface Props {
  transcript: string;
  onTranscript: (text: string) => void;
  language: string;
  onLanguage: (code: string) => void;
  otherLanguage: string;
  onOtherLanguage: (tag: string) => void;
  micLang: string;
}

/**
 * Voice-first capture. The SAME editable field receives typing, browser speech recognition
 * (only where supported, only after a click) and OS-level dictation such as Wispr Flow.
 * There is no Wispr Flow SDK/API integration: Wispr Flow simply types into the focused field.
 */
export function TranscriptEditor({ transcript, onTranscript, language, onLanguage, otherLanguage, onOtherLanguage, micLang }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(transcript);
  latest.current = transcript;

  const speech = useSpeechRecognition(micLang, (text) => {
    if (!text) return;
    const base = latest.current;
    onTranscript(base && !/\s$/.test(base) ? `${base} ${text}` : base + text);
  });

  // Focus on arrival so OS-level dictation (e.g. Wispr Flow) types straight into the field.
  // Deferred so it runs after the app shell moves focus to <main> on navigation.
  useEffect(() => {
    const t = setTimeout(() => area.current?.focus(), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <section aria-labelledby="say-heading" className="space-y-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <button
          type="button"
          onClick={speech.listening ? speech.stop : speech.start}
          disabled={!speech.supported}
          aria-pressed={speech.listening}
          aria-describedby="mic-note"
          className={`group relative grid h-24 w-24 place-items-center rounded-full border transition-all disabled:cursor-not-allowed ${
            speech.listening
              ? "border-alert-500/70 bg-alert-50 text-alert-700 shadow-[0_0_0_10px_rgb(244_91_91/0.12)]"
              : speech.supported
                ? "border-water-500/60 bg-gradient-to-b from-water-600 to-[#035a88] text-white shadow-[0_0_0_10px_rgb(56_189_248/0.08),0_14px_36px_-10px_rgb(3_118_176/0.9)] hover:shadow-[0_0_0_14px_rgb(56_189_248/0.12)]"
                : "border-surface-line bg-surface-raised text-ink-mute"
          }`}
        >
          {speech.listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border border-alert-500/50" />}
          {speech.listening ? <Square size={30} aria-hidden /> : speech.supported ? <Mic size={34} aria-hidden /> : <MicOff size={30} aria-hidden />}
          <span className="sr-only">{speech.listening ? "Stop voice input" : "Start voice input"}</span>
        </button>
        <div>
          <h2 id="say-heading" className="text-xl">{speech.listening ? "Listening… describe what you see" : "Tell us what is happening near you"}</h2>
          <p id="mic-note" className="mt-1 text-sm text-ink-soft">
            {speech.supported
              ? "Tap the microphone and speak, or dictate with Wispr Flow into the box below. Nothing is sent until you confirm."
              : "Browser voice input is not available here. Use Wispr Flow or your device's dictation into the box below, or type."}
          </p>
        </div>
        <fieldset>
          <legend className="sr-only">Report language</legend>
          <div className="inline-flex rounded-lg border border-surface-line bg-surface-deep p-0.5" role="radiogroup" aria-label="Report language">
            {LANGUAGES.map((l) => (
              <label key={l.value} className={`cursor-pointer rounded-md px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-water-500 ${language === l.value ? "bg-water-50 font-semibold text-water-700 shadow-[inset_0_0_0_1px_rgb(56_189_248/0.4)]" : "text-ink-soft hover:text-ink"}`}>
                <input type="radio" name="language" className="sr-only" value={l.value} checked={language === l.value} onChange={() => onLanguage(l.value)} />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
        {language === "other" && (
          <div className="w-full max-w-xs text-left">
            <label htmlFor="other-lang" className="field-label">Language code (optional, e.g. ta-IN)</label>
            <input id="other-lang" className="field" value={otherLanguage} onChange={(e) => onOtherLanguage(e.target.value)} placeholder="ta-IN" maxLength={16} />
          </div>
        )}
      </div>

      <div>
        <label htmlFor="transcript" className="field-label">Your words (editable transcript)</label>
        <textarea
          id="transcript"
          ref={area}
          lang={micLang}
          rows={5}
          value={transcript}
          onChange={(e) => onTranscript(e.target.value)}
          placeholder="e.g. There is water collecting near the bus stop after the rain, and the drain is barely taking water."
          className="field min-h-[8rem] resize-y border-water-500/40 text-base leading-relaxed focus:border-water-500 focus:ring-4 focus:ring-water-500/15"
          aria-describedby="dictation-hint"
        />
        {speech.listening && speech.interim && (
          <p className="mt-1 rounded bg-water-50 px-2 py-1 text-sm italic text-water-700" aria-live="polite">Hearing: {speech.interim}</p>
        )}
      </div>
      {speech.error && <p role="alert" className="rounded-lg border border-alert-500/40 bg-alert-50 p-2 text-sm text-alert-700">{speech.error}</p>}

      <p id="dictation-hint" className="flex items-start gap-2 text-xs text-ink-soft">
        <Keyboard size={14} aria-hidden className="mt-0.5 shrink-0 text-water-500" />
        <span><strong className="text-ink">Wispr Flow:</strong> works as system-wide dictation. Keep this box focused and dictate; the text appears here like typing. MonsoonMosaic has no Wispr Flow SDK or API connection.</span>
      </p>

      <div>
        <p className="field-label">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_SENTENCES.map((s) => (
            <button key={s} type="button" className="btn-secondary btn-sm max-w-full text-left" onClick={() => { onTranscript(s); area.current?.focus(); }}>
              {s.length > 60 ? s.slice(0, 57) + "..." : s}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-ink-mute">Examples about the synthetic demo ward, not real places.</p>
      </div>
    </section>
  );
}
