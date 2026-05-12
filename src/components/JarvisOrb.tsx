import { cn } from "@/lib/utils";

type Status = "idle" | "listening" | "thinking" | "speaking";

interface JarvisOrbProps {
  status: Status;
  level?: number; // 0..1 mic level
}

export function JarvisOrb({ status, level = 0 }: JarvisOrbProps) {
  const scale = 1 + Math.min(level, 1) * 0.18;
  return (
    <div className="relative flex items-center justify-center" aria-label={`Jarvis ${status}`}>
      {/* outer rotating rings */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="absolute size-[280px] rounded-full border border-primary/20 animate-jarvis-spin-slow" />
        <div
          className="absolute size-[340px] rounded-full border border-accent/15 animate-jarvis-spin-slow"
          style={{ animationDirection: "reverse", animationDuration: "26s" }}
        />
        <div className="absolute size-[400px] rounded-full border border-primary/10" />
      </div>

      {/* glow halo */}
      <div
        className={cn(
          "absolute size-[260px] rounded-full blur-3xl transition-opacity duration-500",
          status === "idle" && "opacity-40",
          status === "listening" && "opacity-90",
          status === "thinking" && "opacity-70",
          status === "speaking" && "opacity-100",
        )}
        style={{ background: "var(--jarvis-glow)" }}
      />

      {/* core orb */}
      <div
        className={cn(
          "relative size-[200px] rounded-full transition-transform duration-150",
          status === "idle" && "animate-jarvis-float",
          status === "speaking" && "animate-jarvis-pulse",
        )}
        style={{
          background: "var(--gradient-orb)",
          boxShadow: "var(--shadow-glow)",
          transform: status === "listening" ? `scale(${scale})` : undefined,
        }}
      >
        <div className="absolute inset-3 rounded-full border border-white/20" />
        <div className="absolute inset-8 rounded-full border border-white/10" />
        <div className="absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow-[0_0_20px_white]" />
      </div>

      {/* status dots */}
      <div className="absolute -bottom-16 flex gap-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={cn(
              "size-1.5 rounded-full bg-primary/40",
              status === "thinking" && "animate-jarvis-pulse",
            )}
            style={{ animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </div>
    </div>
  );
}
