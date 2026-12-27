import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useVivisSound } from "@/audio/vivisSound";

export type VivisSplashScreenProps = {
  onFinish?: () => void;
  durationMs?: number;
  soundEnabled?: boolean;
  audioSrc?: string;
};

const DOT_COUNT = 10;
const EXIT_FADE_MS = 260;

/** Écran de démarrage animé VIVIS. */
export function VivisSplashScreen({
  onFinish,
  durationMs = 2800,
  soundEnabled = true,
  audioSrc,
}: VivisSplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const finishRef = useRef(onFinish);
  const shouldFinish = onFinish !== undefined;
  const { muted, needsGesture, onUserGesture, toggleMuted } = useVivisSound({
    enabled: soundEnabled,
    audioSrc,
  });

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (!shouldFinish) return;
    const totalDuration = Math.max(0, durationMs);
    const exitTimer = window.setTimeout(() => setExiting(true), Math.max(0, totalDuration - EXIT_FADE_MS));
    const finishTimer = window.setTimeout(() => finishRef.current?.(), totalDuration);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(finishTimer);
    };
  }, [durationMs, shouldFinish]);

  return (
    <main
      className={`vivis-splash${exiting ? " vivis-splash--exiting" : ""}`}
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      onPointerDown={onUserGesture}
      onKeyDown={onUserGesture}
    >
      <button
        className={`vivis-splash__sound-toggle${needsGesture ? " vivis-splash__sound-toggle--needs-gesture" : ""}`}
        type="button"
        disabled={!soundEnabled}
        aria-label={needsGesture || muted ? "Activer le son du splash" : "Couper le son du splash"}
        aria-pressed={!muted && !needsGesture}
        onClick={(event) => {
          event.stopPropagation();
          if (needsGesture) onUserGesture();
          else toggleMuted();
        }}
      >
        {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        {needsGesture && <span>Activer le son</span>}
      </button>

      <section className="vivis-splash__brand" aria-label="VIVIS, services de livraison">
        <div className="vivis-splash__lockup">
          <span className="vivis-splash__speed-lines" aria-hidden="true">
            <span className="vivis-splash__speed-line vivis-splash__speed-line--long" />
            <span className="vivis-splash__speed-line vivis-splash__speed-line--medium" />
            <span className="vivis-splash__speed-line vivis-splash__speed-line--short" />
          </span>
          <h1 className="vivis-splash__wordmark">VIVIS</h1>
        </div>
        <p className="vivis-splash__tagline">Services de livraison</p>
      </section>

      <div className="vivis-splash__spinner" aria-hidden="true">
        {Array.from({ length: DOT_COUNT }, (_, index) => (
          <span
            className="vivis-splash__dot"
            key={index}
            style={{
              "--vivis-dot-angle": `${index * 36}deg`,
              opacity: 1 - index * 0.075,
            } as CSSProperties}
          />
        ))}
      </div>
      <span className="sr-only">Démarrage de VIVIS…</span>
    </main>
  );
}
