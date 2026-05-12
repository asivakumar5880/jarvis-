import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Square, Volume2, VolumeX } from "lucide-react";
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
      { title: "Jarvis — Your AI Voice Assistant" },
      {
        name: "description",
        content:
          "Jarvis is a futuristic AI voice assistant that understands Tamil + English commands.",
      },
    ],
  }),
});

type Msg = { role: "user" | "assistant"; content: string };
type Status = "idle" | "listening" | "thinking" | "speaking";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/jarvis-chat`;

function JarvisPage() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Hello boss. Naan Jarvis. Mic press pannunga, illa keezhe type pannunga — naan ready.",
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

  const handleSend = useCallback(
    async (userText: string) => {
      const trimmed = userText.trim();
      if (!trimmed) return;
      stopSpeaking();
      const next: Msg[] = [...messages, { role: "user", content: trimmed }];
      setMessages(next);
      setStatus("thinking");

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        const resp = await fetch(CHAT_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({ messages: next }),
          signal: ctrl.signal,
        });

        if (resp.status === 429) {
          toast.error("Rate limit reached. Konjam wait pannunga.");
          setStatus("idle");
          return;
        }
        if (resp.status === 402) {
          toast.error("AI credits theendiruchu. Add funds in workspace.");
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
          speak(assistant, () => setStatus("idle"));
        } else {
          setStatus("idle");
        }
      } catch (e: any) {
        if (e.name !== "AbortError") {
          console.error(e);
          toast.error("Connection issue. Try again.");
        }
        setStatus("idle");
      }
    },
    [messages, muted],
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

  const { isListening, supported, start, stop } = useSpeechRecognition(onVoiceResult);

  useEffect(() => {
    if (isListening) setStatus("listening");
    else if (status === "listening") setStatus("idle");
  }, [isListening]); // eslint-disable-line

  const toggleMic = () => {
    if (!supported) {
      toast.error("Voice input not supported in this browser. Use Chrome.");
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
            <h1 className="text-sm font-semibold tracking-[0.3em] text-primary text-glow">
              J.A.R.V.I.S
            </h1>
          </div>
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
        </header>

        {/* Orb */}
        <section className="my-10 flex flex-1 flex-col items-center justify-center gap-10">
          <JarvisOrb status={status} />

          <div className="min-h-[2.5rem] max-w-xl text-center text-sm text-muted-foreground">
            {interim ? (
              <span className="italic text-foreground/80">"{interim}"</span>
            ) : status === "listening" ? (
              "Sollunga boss..."
            ) : status === "thinking" ? (
              "Yosichittu irukken..."
            ) : status === "speaking" ? (
              "Speaking..."
            ) : (
              'Try: "Open WhatsApp", "Call Amma", "Flashlight on", or ask me anything.'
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
              placeholder="Type a command for Jarvis..."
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
