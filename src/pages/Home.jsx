import { useState, useRef } from "react";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const MODEL = "gemini-3-flash-preview";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

// UI languages (local codes; only names go into the prompt)
const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ha", label: "Hausa" },
  { code: "yo", label: "Yoruba" },
  { code: "ig", label: "Igbo" },
  { code: "pcm", label: "Nigerian Pidgin" },
  { code: "isoko", label: "Isoko" },
  { code: "urhobo", label: "Urhobo" },
  { code: "edo", label: "Edo (Bini)" },
  { code: "tiv", label: "Tiv" },
  { code: "ijaw", label: "Ijaw" },
  { code: "ibibio", label: "Ibibio" },
  { code: "sw", label: "Swahili" },
  { code: "am", label: "Amharic" },
  { code: "fr", label: "French" },
];

const LANGUAGE_NAMES = LANGUAGES.reduce((acc, l) => {
  acc[l.code] = l.label;
  return acc;
}, {});

// Map app language codes to speech language tags
const SPEECH_LANG_MAP = {
  en: "en-NG", // Try Nigerian English if available, else falls back
  ha: "ha-NG",
  yo: "yo-NG",
  ig: "ig-NG",
  pcm: "en-NG", // Approximate with Nigerian English
  isoko: "en-NG",
  urhobo: "en-NG",
  edo: "en-NG",
  tiv: "en-NG",
  ijaw: "en-NG",
  ibibio: "en-NG",
  sw: "sw-KE",
  am: "am-ET",
  fr: "fr-FR",
};

function getSpeechLang(code) {
  return SPEECH_LANG_MAP[code] || "en-US";
}

export default function Home() {
  const [text, setText] = useState("");
  const [sourceLang, setSourceLang] = useState("ha");
  const [targetLang, setTargetLang] = useState("en");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isRecording, setIsRecording] = useState(false);

  const recognitionRef = useRef(null);

  async function handleTranslate() {
    if (!text.trim()) return;

    if (!API_KEY) {
      setError("Missing Gemini API key. Set VITE_GEMINI_API_KEY in .env");
      return;
    }

    if (sourceLang === targetLang) {
      setResult(text);
      setError("");
      return;
    }

    const srcName = LANGUAGE_NAMES[sourceLang] || sourceLang;
    const tgtName = LANGUAGE_NAMES[targetLang] || targetLang;

    setLoading(true);
    setError("");
    setResult("");

    try {
      const prompt = `
You are a translation engine for African languages.

Translate the following text from ${srcName} to ${tgtName}.
- Only output the translated text.
- Do not add any explanations or extra words.
- Preserve names and key cultural terms appropriately.

Text:
${text}
`.trim();

      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        const msg = (data.error && data.error.message) || `API error: ${res.status}`;
        throw new Error(msg);
      }

      const candidate = data.candidates && data.candidates[0];
      const parts = (candidate && candidate.content && candidate.content.parts) || [];
      const translated = parts.map((p) => p.text || "").join("").trim();

      setResult(translated || "(No translation returned)");
    } catch (err) {
      console.error(err);
      setError(err && err.message ? err.message : "Could not translate. Check API key or network.");
    } finally {
      setLoading(false);
    }
  }

  function swapLanguages() {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setResult("");
  }

  // Toggle microphone recording for source text
  function toggleRecording() {
    const SpeechRecognition =
      typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    // If already recording, stop it
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;

    recognition.lang = getSpeechLang(sourceLang);
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsRecording(true);
      setError("");
    };

    recognition.onend = () => {
      setIsRecording(false);
      recognitionRef.current = null;
    };

    recognition.onerror = (event) => {
      console.error(event);
      setIsRecording(false);
      recognitionRef.current = null;
      setError("Speech recognition error: " + event.error);
    };

    recognition.onresult = (event) => {
      if (!event.results || !event.results[0] || !event.results[0][0]) return;
      const transcript = event.results[0][0].transcript;
      setText(transcript);
    };

    recognition.start();
  }

  // Speak out the translated result
  function speakResult() {
    if (!result) return;

    if (typeof window === "undefined" || !window.speechSynthesis) {
      setError("Speech synthesis is not supported in this browser.");
      return;
    }

    const utterance = new SpeechSynthesisUtterance(result);
    utterance.lang = getSpeechLang(targetLang);

    const voices = window.speechSynthesis.getVoices() || [];

    // Try to pick a voice that matches language or sounds African
    const langTag = utterance.lang;
    const langOnly = langTag.split("-")[0];

    let selectedVoice =
      voices.find((v) => v.lang === langTag) ||
      voices.find((v) => v.lang.startsWith(langOnly)) ||
      voices.find((v) => /Nigeria|Kenya|Ghana|Africa/i.test(v.name));

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    window.speechSynthesis.cancel(); // stop any previous speech
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-sky-50 text-slate-900 flex items-center justify-center px-4 py-10">
      <div className="relative w-full max-w-6xl">
        {/* Ambient blobs */}
        <div className="pointer-events-none absolute -top-32 -left-16 h-64 w-64 rounded-full bg-indigo-300/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-8 h-72 w-72 rounded-full bg-emerald-300/30 blur-3xl" />

        {/* Main glass card */}
        <div className="relative bg-white/90 border border-slate-200 rounded-3xl shadow-[0_20px_60px_rgba(15,23,42,0.18)] overflow-hidden backdrop-blur-md">
          {/* Top bar */}
          <header className="border-b border-slate-200/80 px-5 md:px-8 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white/80">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-400 via-sky-400 to-emerald-400 flex items-center justify-center text-xs font-semibold text-slate-950 shadow-lg shadow-indigo-300/60">
                AL
              </div>
              <div>
                <h1 className="text-lg md:text-xl font-semibold tracking-tight">
                  African Language Lab
                </h1>
                <p className="text-[11px] md:text-xs text-slate-500">
                  Experimental translator for Nigerian and African indigenous languages
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 justify-start md:justify-end">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-700 border border-slate-200">
                <span className="mr-1 h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Live · African Language Lab AI
              </span>
              <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-medium text-indigo-700 border border-indigo-200">
                African languages focused
              </span>
            </div>
          </header>

          {/* Decorative gradient strip */}
          <div className="h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />

          {/* Main content */}
          <div className="px-5 md:px-8 py-6 md:py-8 grid grid-cols-1 md:grid-cols-[1.25fr_auto_1.25fr] gap-6 md:gap-8 items-stretch bg-white/70">
            {/* Source card */}
            <div className="relative">
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-indigo-400/10 via-transparent to-emerald-400/10 blur-xl pointer-events-none" />
              <div className="relative rounded-2xl bg-white border border-slate-200 p-4 md:p-5 shadow-lg shadow-slate-200 transform -rotate-1 hover:rotate-0 hover:-translate-y-0.5 transition">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="text-xs font-medium uppercase tracking-[0.15em] text-slate-500">
                      Source
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="h-1 w-16 rounded-full bg-gradient-to-r from-indigo-400 to-sky-400" />
                    Context‑aware
                  </div>
                </div>

                <select
                  className="mb-3 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs md:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>

                <textarea
                  className="mt-1 w-full min-h-[180px] md:min-h-[210px] resize-none rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                  placeholder="Drop in a proverb, a casual message or a cultural phrase you want to translate, or tap 'Speak' to dictate..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1 text-[11px] text-slate-500">
                    <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200">
                      {LANGUAGE_NAMES[sourceLang] || "Source"} · input
                    </span>
                    <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200">
                      Dialects welcome
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={toggleRecording}
                    className={
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium shadow-sm transition " +
                      (isRecording
                        ? "bg-rose-50 border-rose-300 text-rose-600"
                        : "bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100")
                    }
                  >
                    <span
                      className={
                        "h-1.5 w-1.5 rounded-full " +
                        (isRecording ? "bg-rose-500 animate-pulse" : "bg-slate-400")
                      }
                    />
                    {isRecording ? "Listening..." : "Speak"}
                  </button>
                </div>
              </div>
            </div>

            {/* Center column */}
            <div className="flex flex-col items-center justify-center gap-4">
              <button
                type="button"
                onClick={swapLanguages}
                className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-3 py-2 text-xs md:text-sm font-medium text-slate-700 shadow-md shadow-slate-200 hover:bg-slate-50 hover:border-slate-400 transition"
              >
                ⇄
                <span className="ml-1 hidden md:inline">Swap</span>
              </button>

              <button
                type="button"
                onClick={handleTranslate}
                disabled={loading}
                className="relative inline-flex items-center justify-center rounded-full bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-400 px-6 py-2.5 text-xs md:text-sm font-semibold text-slate-950 shadow-lg shadow-indigo-300/60 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-950 animate-pulse" />
                    Translating…
                  </span>
                ) : (
                  "Translate"
                )}
              </button>

              <div className="mt-1 text-[10px] text-slate-500 text-center max-w-[140px]">
                AL interprets idioms, code‑switching and cultural context.
              </div>
            </div>

            {/* Target card */}
            <div className="relative">
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-tl from-emerald-400/10 via-transparent to-indigo-400/10 blur-xl pointer-events-none" />
              <div className="relative rounded-2xl bg-white border border-slate-200 p-4 md:p-5 shadow-lg shadow-slate-200 transform rotate-1 hover:rotate-0 hover:-translate-y-0.5 transition">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    <span className="text-xs font-medium uppercase tracking-[0.15em] text-slate-500">
                      Target
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    Cultural nuance
                    <span className="h-1 w-12 rounded-full bg-gradient-to-r from-emerald-400 to-indigo-400" />
                  </div>
                </div>

                <select
                  className="mb-3 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs md:text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>

                <div className="mt-1 w-full min-h-[180px] md:min-h-[210px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 whitespace-pre-wrap">
                  {error && (
                    <p className="text-rose-500 text-sm mb-1">{error}</p>
                  )}
                  {!error && result && <p>{result}</p>}
                  {!error && !result && (
                    <p className="text-slate-500 text-sm">
                      Your translation will crystallize here.
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1 text-[11px] text-slate-500">
                    <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200">
                      {LANGUAGE_NAMES[targetLang] || "Target"} · output
                    </span>
                    <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200">
                      Single‑line output only
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={speakResult}
                    disabled={!result}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium shadow-sm bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                    Play audio
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom strip */}
          <div className="border-t border-slate-200/80 px-5 md:px-8 py-3 flex flex-wrap items-center justify-between gap-2 bg-white/80">
            <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
              <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200">
                Hausa · Yoruba · Igbo · Isoko · Urhobo · Edo · Tiv · Ijaw · Ibibio · Pidgin
              </span>
            </div>
            <div className="text-[10px] text-slate-500 text-right">
              AL @ 2026
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}