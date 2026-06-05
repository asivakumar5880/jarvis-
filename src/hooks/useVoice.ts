import { useCallback, useEffect, useRef, useState } from "react";

type Listener = (text: string, isFinal: boolean) => void;
type Lang = "tamil" | "english" | "tanglish";

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: { new (): SpeechRecognitionLike };
    webkitSpeechRecognition?: { new (): SpeechRecognitionLike };
  }
}

export function useSpeechRecognition(onResult: Listener, recLang: string = "en-IN") {
  const [isListening, setIsListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const Ctor =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;
    if (!Ctor) {
      setSupported(false);
      return;
    }
    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = recLang; // Dynamically set language
    rec.onresult = (e: any) => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (final) onResult(final.trim(), true);
      else if (interim) onResult(interim.trim(), false);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recRef.current = rec;
    return () => {
      rec.abort();
    };
  }, [onResult, recLang]); // Re-init when lang changes

  const start = useCallback(() => {
    if (!recRef.current) return;
    try {
      recRef.current.start();
      setIsListening(true);
    } catch {
      /* already started */
    }
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
    setIsListening(false);
  }, []);

  return { isListening, supported, start, stop };
}

/**
 * Speak text using the browser's speech synthesis.
 * Picks the best available voice for the given language.
 */
export function speak(text: string, lang: Lang = "tanglish", onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);

  const voices = window.speechSynthesis.getVoices();

  if (lang === "tamil") {
    // Prefer a Tamil (ta-IN) voice
    u.lang = "ta-IN";
    u.rate = 0.92;
    u.pitch = 1.05;
    const v =
      voices.find((v) => /ta-IN|ta_IN/i.test(v.lang)) ||
      voices.find((v) => /ta/i.test(v.lang)) ||
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /en/i.test(v.lang));
    if (v) u.voice = v;
  } else if (lang === "english") {
    u.lang = "en-IN";
    u.rate = 1;
    u.pitch = 1;
    const v =
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /en-GB/i.test(v.lang)) ||
      voices.find((v) => /en/i.test(v.lang));
    if (v) u.voice = v;
  } else {
    // Tanglish — use en-IN (handles mixed content best)
    u.lang = "en-IN";
    u.rate = 1;
    u.pitch = 1;
    const v =
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /ta-IN|ta_IN/i.test(v.lang)) ||
      voices.find((v) => /en/i.test(v.lang));
    if (v) u.voice = v;
  }

  u.onend = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
