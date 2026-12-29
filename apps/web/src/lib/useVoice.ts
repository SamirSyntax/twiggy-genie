import { useState, useSyncExternalStore } from "react";

type Recognition = {
  lang: string; start: () => void; stop: () => void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void; onend: () => void;
};
const getRecognition = () => {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};
const never = () => () => {};

export function useVoice(onText: (text: string) => void, onError: (text: string) => void) {
  const supported = useSyncExternalStore(never, () => !!getRecognition(), () => false);
  const [listening, setListening] = useState(false);
  function listen() {
    const Speech = getRecognition();
    const r = new Speech();
    r.lang = "en-IN";
    r.onresult = (e) => onText(e.results[e.results.length - 1][0].transcript);
    r.onerror = () => onError("Couldn't hear that. Check microphone permission and try again.");
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  }
  return { supported, listening, listen };
}

export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const speech = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, ""));
  speech.lang = "en-IN";
  window.speechSynthesis.speak(speech);
}
