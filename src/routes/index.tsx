import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Square, Volume2, VolumeX, Languages } from "lucide-react";
import { JarvisOrb } from "@/components/JarvisOrb";
import { speak, stopSpeaking, useSpeechRecognition } from "@/hooks/useVoice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  component: JarvisPage,
  head: () => ({
    meta: [
      { title: "J.A.R.V.I.S — AI Voice Assistant by Siva Kumar" },
      {
        name: "description",
        content:
          "Jarvis — Built by Siva Kumar. Speaks fluent Tamil & English. Updated daily like ChatGPT.",
      },
    ],
  }),
});

type Msg = { role: "user" | "assistant"; content: string };
type Status = "idle" | "listening" | "thinking" | "speaking";
type Lang = "tamil" | "english" | "tanglish";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/jarvis-chat`;

const LANG_CONFIG: Record<Lang, { label: string; recLang: string; greeting: string; placeholder: string }> = {
  tamil: {
    label: "தமிழ்",
    recLang: "ta-IN",
    greeting: "வணக்கம் boss! நான் Jarvis — Siva Kumar என்னை உருவாக்கினாங்க. தினமும் update ஆவேன். 'என்ன செய்ய முடியும்' னு கேளுங்க, அல்லது interview prep-க்கு company name சொல்லுங்க!",
    placeholder: "கேள்வி கேளுங்க அல்லது 'TCS interview questions' சொல்லுங்க...",
  },
  english: {
    label: "English",
    recLang: "en-IN",
    greeting: "Hello boss! I'm Jarvis v05/06/2026, built by Siva Kumar. Updated daily. Say 'what can you do' for features, or 'I have an interview at [Company]' for interview prep!",
    placeholder: "Ask anything or say 'Google interview questions'...",
  },
  tanglish: {
    label: "Tanglish",
    recLang: "en-IN",
    greeting: "Hello boss! Naan Jarvis v05/06/2026 — Siva Kumar build பண்ணாங்க. Daily update aaguveen. 'What can you do' nu kelunga features-ku, illa 'TCS interview-ku questions sollu' nu sollunga!",
    placeholder: "Kelu boss — or type 'Zoho interview questions'...",
  },
};

const STATUS_TEXT: Record<Lang, Record<Status, string>> = {
  tamil: {
    idle: '"TCS interview questions sollu" | "உன்னோட features என்ன?" | "WhatsApp திற" — ஏதாவது கேளுங்க boss.',
    listening: "சொல்லுங்க boss...",
    thinking: "யோசிக்கிறேன்...",
    speaking: "பேசுகிறேன்...",
  },
  english: {
    idle: 'Try: "Google interview questions" | "What can you do?" | "Open WhatsApp" — I\'m ready boss.',
    listening: "Listening boss...",
    thinking: "Thinking...",
    speaking: "Speaking...",
  },
  tanglish: {
    idle: 'Try: "Zoho interview prep" | "What features do you have?" | "Flashlight on" — ready boss.',
    listening: "Sollunga boss...",
    thinking: "Yosichittu irukken...",
    speaking: "Speaking...",
  },
};

function JarvisPage() {
  const [lang, setLang] = useState<Lang>("tanglish");
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content: LANG_CONFIG["tanglish"].greeting,
    },
  ]);
  const [status, setStatus] = useState<Status>("idle");
  const [interim, setInterim] = useState("");
  const [muted, setMuted] = useState(false);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 9e9, behavior: "smooth" });
  }, [messages, interim]);

  // Prime voices list
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  // When language changes, show appropriate greeting
  const switchLang = (newLang: Lang) => {
    if (newLang === lang) return;
    setLang(newLang);
    stopSpeaking();
    const greeting = LANG_CONFIG[newLang].greeting;
    setMessages([{ role: "assistant", content: greeting }]);
    if (!muted) {
      setTimeout(() => {
        speak(greeting, newLang, () => {});
      }, 200);
    }
    toast.success(`Language switched to ${LANG_CONFIG[newLang].label}`);
  };

  const handleSend = useCallback(
    async (userText: string) => {
      const trimmed = userText.trim();
      if (!trimmed) return;
      stopSpeaking();
      const next: Msg[] = [...messages, { role: "user", content: trimmed }];
      setMessages(next);
      setStatus("thinking");

      // Add language instruction to the message context
      const langInstruction = lang === "tamil"
        ? "[Respond ONLY in fluent Tamil. Use Tamil script.]"
        : lang === "english"
        ? "[Respond ONLY in English.]"
        : "[Respond in natural Tanglish — Tamil + English mix.]";

      const augmentedMessages = [
        { role: "user" as const, content: langInstruction },
        ...next,
      ];

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        const resp = await fetch(CHAT_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({ messages: augmentedMessages }),
          signal: ctrl.signal,
        });

        if (resp.status === 429) {
          toast.error(lang === "tamil" ? "வேகமாக அனுப்புகிறீர்கள். கொஞ்சம் wait பண்ணுங்க." : "Rate limit reached. Konjam wait pannunga.");
          setStatus("idle");
          return;
        }
        if (resp.status === 402) {
          toast.error(lang === "tamil" ? "AI credits முடிந்துவிட்டது. Funds add பண்ணுங்க." : "AI credits theendiruchu. Add funds in workspace.");
          setStatus("idle");
          return;
        }
        if (!resp.ok || !resp.body) throw new Error("Stream failed");

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let assistant = "";
        setMessages((m) => [...m, { role: "assistant", content: "" }]);

        const flushAssistant = (chunk: string) => {
          assistant += chunk;
          setMessages((m) => {
            const copy = [...m];
            copy[copy.length - 1] = { role: "assistant", content: assistant };
            return copy;
          });
        };

        let done = false;
        while (!done) {
          const { done: d, value } = await reader.read();
          if (d) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) !== -1) {
            let line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (!line.startsWith("data: ")) continue;
            const json = line.slice(6).trim();
            if (json === "[DONE]") {
              done = true;
              break;
            }
            try {
              const p = JSON.parse(json);
              const c = p.choices?.[0]?.delta?.content;
              if (c) flushAssistant(c);
            } catch {
              buf = line + "\n" + buf;
              break;
            }
          }
        }

        // Speak full reply
        if (assistant && !muted) {
          setStatus("speaking");
          speak(assistant, lang, () => setStatus("idle"));
        } else {
          setStatus("idle");
        }
      } catch (e: any) {
        if (e.name !== "AbortError") {
          console.error(e);
          toast.error(lang === "tamil" ? "இணைப்பு பிரச்சனை. மீண்டும் முயற்சி செய்யுங்க." : "Connection issue. Try again.");
        }
        setStatus("idle");
      }
    },
    [messages, muted, lang],
  );

  const onVoiceResult = useCallback(
    (t: string, isFinal: boolean) => {
      if (!isFinal) {
        setInterim(t);
        return;
      }
      setInterim("");
      handleSend(t);
    },
    [handleSend],
  );

  const { isListening, supported, start, stop } = useSpeechRecognition(
    onVoiceResult,
    LANG_CONFIG[lang].recLang,
  );

  useEffect(() => {
    if (isListening) setStatus("listening");
    else if (status === "listening") setStatus("idle");
  }, [isListening]); // eslint-disable-line

  const toggleMic = () => {
    if (!supported) {
      toast.error(lang === "tamil" ? "இந்த browser-ல் voice input support இல்லை. Chrome பயன்படுத்துங்க." : "Voice input not supported. Use Chrome.");
      return;
    }
    stopSpeaking();
    if (isListening) stop();
    else start();
  };

  const cancelAll = () => {
    abortRef.current?.abort();
    stopSpeaking();
    stop();
    setStatus("idle");
  };

  const interimText = interim
    ? `"${interim}"`
    : STATUS_TEXT[lang][status];

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* background grid */}
      <div className="absolute inset-0 jarvis-grid opacity-40" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary/10 to-transparent" />

      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-2 rounded-full bg-primary shadow-[0_0_12px_var(--jarvis-cyan)]" />
            <div>
              <h1 className="text-sm font-semibold tracking-[0.3em] text-primary text-glow">
                J.A.R.V.I.S
              </h1>
              <p className="text-[10px] text-muted-foreground tracking-widest">
                BY SIVA KUMAR · v05/06/2026 · DAILY UPDATES
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Selector */}
            <div className="flex items-center gap-1 rounded-full border border-primary/25 bg-card/60 p-1 backdrop-blur-sm">
              <Languages className="size-3.5 text-muted-foreground ml-2 mr-1" />
              {(["tamil", "english", "tanglish"] as Lang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => switchLang(l)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide transition-all",
                    lang === l
                      ? "bg-primary text-primary-foreground shadow-[0_0_10px_var(--jarvis-cyan)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {LANG_CONFIG[l].label}
                </button>
              ))}
            </div>

            {/* Status badge */}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden sm:inline">SYSTEM</span>
              <span
                className={cn(
                  "rounded-full border border-primary/30 px-2 py-0.5 uppercase tracking-widest",
                  status === "idle" && "text-primary",
                  status === "listening" && "text-accent",
                  status === "thinking" && "text-primary",
                  status === "speaking" && "text-primary",
                )}
              >
                {status}
              </span>
            </div>
          </div>
        </header>

        {/* Orb */}
        <section className="my-10 flex flex-1 flex-col items-center justify-center gap-10">
          <JarvisOrb status={status} />

          <div className="min-h-[2.5rem] max-w-xl text-center text-sm text-muted-foreground">
            {interim ? (
              <span className="italic text-foreground/80">"{interim}"</span>
            ) : (
              <span>{interimText}</span>
            )}
          </div>
        </section>

        {/* Conversation */}
        <section
          ref={scrollRef}
          className="mb-4 max-h-64 overflow-y-auto rounded-2xl border border-primary/15 bg-card/40 p-4 backdrop-blur-sm"
        >
          <div className="space-y-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "flex",
                  m.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[80%] rounded-xl px-3 py-2 text-sm leading-relaxed",
                    m.role === "user"
                      ? "bg-primary/15 text-foreground border border-primary/30"
                      : "bg-secondary/60 text-foreground/95 border border-border",
                  )}
                >
                  {m.content || (
                    <span className="opacity-50">···</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Controls */}
        <footer className="flex items-center gap-2 pb-4">
          <Button
            type="button"
            onClick={toggleMic}
            size="lg"
            className={cn(
              "h-12 w-12 rounded-full p-0 transition-all",
              isListening
                ? "bg-accent text-accent-foreground shadow-[0_0_30px_var(--jarvis-glow)]"
                : "bg-primary text-primary-foreground hover:opacity-90",
            )}
            aria-label={isListening ? "Stop listening" : "Start listening"}
          >
            {isListening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
          </Button>

          <form
            className="flex flex-1 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text;
              setText("");
              handleSend(t);
            }}
          >
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={LANG_CONFIG[lang].placeholder}
              className="h-12 rounded-full border-primary/25 bg-card/60 px-5 backdrop-blur-sm focus-visible:ring-primary/40"
            />
            <Button
              type="submit"
              size="lg"
              variant="secondary"
              className="h-12 w-12 rounded-full p-0"
              aria-label="Send"
            >
              <Send className="size-4" />
            </Button>
          </form>

          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-12 w-12 rounded-full p-0 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setMuted((m) => !m);
              stopSpeaking();
            }}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </Button>

          {(status === "thinking" || status === "speaking") && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="h-12 w-12 rounded-full p-0 text-destructive hover:text-destructive"
              onClick={cancelAll}
              aria-label="Stop"
            >
              <Square className="size-5" />
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}
