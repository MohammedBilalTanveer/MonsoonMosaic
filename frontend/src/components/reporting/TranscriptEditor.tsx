import { Keyboard, Mic, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { useSpeechRecognition } from "../../hooks/useSpeechRecognition";
import { LANGUAGES } from "../../utils/formatters";

export const SAMPLE_SENTENCES = [
  "There is water collecting near the bus stop after the rain, and the drain is barely taking water.",
  "The stormwater inlet outside the market is overflowing again.",
  "Water has been standing near the school road since this morning.",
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

export function TranscriptEditor({ transcript, onTranscript, language, onLanguage, otherLanguage, onOtherLanguage, micLang }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(transcript);
  latest.current = transcript;

  // Recognised text is appended to the SAME editable field used by typing and Wispr Flow.
  const speech = useSpeechRecognition(micLang, (text) => {
    if (!text) return;
    const base = latest.current;
    onTranscript(base && !/\s$/.test(base) ? `${base} ${text}` : base + text);
  });

  // Focus on arrival so OS-level dictation (e.g. Wispr Flow) types straight into the field.
  useEffect(() => area.current?.focus(), []);

  return (
    <section aria-labelledby="say-heading" className="card-pad space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="say-heading">Tell us what is happening near you</h2>
          <p className="text-sm text-ink-soft">Speak or dictate, or type. You can edit everything before you submit.</p>
        </div>
        <fieldset>
          <legend className="field-label">Language</legend>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Report language">
            {LANGUAGES.map((l) => (
              <label key={l.value} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-water-500 ${language === l.value ? "border-water-600 bg-water-50 font-semibold text-water-700" : "border-surface-line bg-white text-ink-soft hover:bg-surface-alt"}`}>
                <input type="radio" name="language" className="sr-only" value={l.value} checked={language === l.value} onChange={() => onLanguage(l.value)} />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {language === "other" && (
        <div>
          <label htmlFor="other-lang" className="field-label">Language code (optional hint, e.g. ta-IN)</label>
          <input id="other-lang" className="field max-w-xs" value={otherLanguage} onChange={(e) => onOtherLanguage(e.target.value)} placeholder="ta-IN" maxLength={16} />
        </div>
      )}

      <div>
        <label htmlFor="transcript" className="field-label">Your report (transcript)</label>
        <textarea
          id="transcript"
          ref={area}
          lang={micLang}
          rows={6}
          value={transcript}
          onChange={(e) => onTranscript(e.target.value)}
          placeholder="e.g. There is water collecting near the bus stop after the rain, and the drain is barely taking water."
          className="field min-h-[9rem] resize-y border-2 border-water-500/40 text-base leading-relaxed focus:border-water-600 focus:ring-4 focus:ring-water-100"
          aria-describedby="dictation-hint"
        />
        {speech.listening && speech.interim && (
          <p className="mt-1 rounded bg-water-50 px-2 py-1 text-sm italic text-water-700" aria-live="polite">Hearing: {speech.interim}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {speech.listening ? (
          <button type="button" className="btn-danger" onClick={speech.stop}>
            <Square size={16} aria-hidden /> Stop voice input
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={speech.start} disabled={!speech.supported} aria-describedby="mic-note">
            <Mic size={16} aria-hidden /> Start voice input
          </button>
        )}
        <span id="mic-note" className="text-xs text-ink-mute">
          {speech.supported
            ? "Asks for microphone access only when you click. Text is never submitted automatically."
            : "Browser voice input is not available here. Use Wispr Flow, device dictation or type."}
        </span>
      </div>
      {speech.error && <p role="alert" className="rounded-lg border border-alert-500/40 bg-alert-50 p-2 text-sm text-alert-700">{speech.error}</p>}

      <p id="dictation-hint" className="flex items-start gap-2 text-sm text-ink-soft">
        <Keyboard size={16} aria-hidden className="mt-0.5 shrink-0 text-water-600" />
        <span>You can also use Wispr Flow or your device&apos;s dictation while this field is focused. Typed and dictated text work the same way.</span>
      </p>

      <div>
        <p className="field-label">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_SENTENCES.map((s) => (
            <button key={s} type="button" className="btn-secondary btn-sm max-w-full text-left" onClick={() => { onTranscript(s); area.current?.focus(); }}>
              {s.length > 64 ? s.slice(0, 61) + "..." : s}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-mute">Examples only, not reports about a real location.</p>
      </div>
    </section>
  );
}
