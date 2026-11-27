import { useCallback, useEffect, useRef, useState } from "react";

// Optional browser speech recognition (Web Speech API). Feature-detected at runtime; the
// microphone is only requested after the user clicks start. Text goes to the same editable
// transcript field used by keyboard / Wispr Flow / OS dictation and is never auto-submitted.

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const SPEECH_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone permission was denied. You can type, or use Wispr Flow / your device dictation in the box.",
  "service-not-allowed": "Speech recognition is not allowed in this browser. Please type or use device dictation.",
  "no-speech": "No speech was detected. Try again or type your report.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs a network connection in this browser. Please type or use device dictation.",
  "language-not-supported": "This browser does not support speech recognition for the selected language.",
  aborted: "",
};

export interface SpeechApi {
  supported: boolean;
  listening: boolean;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

export function useSpeechRecognition(lang: string, onFinalText: (text: string) => void): SpeechApi {
  const ctor = getRecognitionCtor();
  const ref = useRef<RecognitionLike | null>(null);
  const cbRef = useRef(onFinalText);
  cbRef.current = onFinalText;
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    ref.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!ctor || ref.current) return;
    setError(null);
    const rec = new ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbRef.current(r[0].transcript.trim());
        else live += r[0].transcript;
      }
      setInterim(live);
    };
    rec.onerror = (e) => {
      const msg = SPEECH_ERRORS[e.error];
      if (msg !== "") setError(msg ?? `Speech recognition error: ${e.error}`);
    };
    rec.onend = () => {
      ref.current = null;
      setListening(false);
      setInterim("");
    };
    ref.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      ref.current = null;
      setError("Could not start speech recognition. Please type your report instead.");
    }
  }, [ctor, lang]);

  // Stop cleanly when the component unmounts (navigation) or the language changes.
  useEffect(() => () => ref.current?.abort(), []);
  useEffect(() => {
    ref.current?.abort();
  }, [lang]);

  return { supported: ctor !== null, listening, interim, error, start, stop };
}
