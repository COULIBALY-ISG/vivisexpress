import { useCallback, useEffect, useRef, useState } from "react";

export const VIVIS_SPLASH_AUDIO_SRC = "/audio/vivis-splash.mp3";

type UseVivisSoundOptions = {
  enabled?: boolean;
  audioSrc?: string | undefined;
};

type VivisSoundController = {
  muted: boolean;
  needsGesture: boolean;
  onUserGesture: () => void;
  toggleMuted: () => void;
};

function isAutoplayBlock(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "NotAllowedError";
}

/** Jingle VIVIS synthétisé localement, avec emplacement audio officiel optionnel. */
export function useVivisSound({
  enabled = true,
  audioSrc,
}: UseVivisSoundOptions = {}): VivisSoundController {
  const [muted, setMuted] = useState(!enabled);
  const [needsGesture, setNeedsGesture] = useState(enabled);
  const mutedRef = useRef(!enabled);
  const enabledRef = useRef(enabled);
  const startedRef = useRef(false);
  const disposedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      mutedRef.current = true;
      setMuted(true);
      if (audioRef.current) audioRef.current.muted = true;
      if (masterGainRef.current && contextRef.current) {
        masterGainRef.current.gain.setTargetAtTime(0, contextRef.current.currentTime, 0.025);
      }
    }
  }, [enabled]);

  const playSynthesizedJingle = useCallback(async () => {
    if (typeof window === "undefined") {
      setNeedsGesture(false);
      return;
    }

    try {
      const browserWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const AudioContextClass = typeof AudioContext !== "undefined" ? AudioContext : browserWindow.webkitAudioContext;
      if (!AudioContextClass) {
        setNeedsGesture(false);
        return;
      }
      const context = contextRef.current ?? new AudioContextClass();
      contextRef.current = context;
      const master = masterGainRef.current ?? context.createGain();
      if (!masterGainRef.current) master.connect(context.destination);
      masterGainRef.current = master;
      master.gain.value = mutedRef.current ? 0 : 1;

      if (context.state !== "running") {
        const resumed = context.resume().then(() => true, () => false);
        const didResume = await Promise.race([
          resumed,
          new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 450)),
        ]);
        const isRunning = () => context.state === "running";
        if (!didResume || !isRunning()) {
          startedRef.current = false;
          setNeedsGesture(true);
          return;
        }
      }

      setNeedsGesture(false);
      const startAt = context.currentTime + 0.025;

      // Whoosh doux : bruit filtré, court, avec une enveloppe sans attaque sèche.
      const noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.42), context.sampleRate);
      const noise = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noise.length; index += 1) {
        noise[index] = (Math.random() * 2 - 1) * (1 - index / noise.length) * 0.55;
      }
      const noiseSource = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const whooshGain = context.createGain();
      noiseSource.buffer = noiseBuffer;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, startAt);
      filter.frequency.exponentialRampToValueAtTime(1450, startAt + 0.16);
      filter.frequency.exponentialRampToValueAtTime(520, startAt + 0.4);
      whooshGain.gain.setValueAtTime(0.0001, startAt);
      whooshGain.gain.exponentialRampToValueAtTime(0.15, startAt + 0.07);
      whooshGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.42);
      noiseSource.connect(filter).connect(whooshGain).connect(master);
      noiseSource.start(startAt);
      noiseSource.stop(startAt + 0.43);

      // Trois notes originales en montée, avec une harmonique légère de carillon.
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((frequency, index) => {
        const noteAt = startAt + 0.2 + index * 0.115;
        const oscillator = context.createOscillator();
        const overtone = context.createOscillator();
        const noteGain = context.createGain();
        const overtoneGain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        overtone.type = "sine";
        overtone.frequency.value = frequency * 2.01;
        noteGain.gain.setValueAtTime(0.0001, noteAt);
        noteGain.gain.exponentialRampToValueAtTime(0.17, noteAt + 0.025);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, noteAt + 0.42);
        overtoneGain.gain.setValueAtTime(0.0001, noteAt);
        overtoneGain.gain.exponentialRampToValueAtTime(0.03, noteAt + 0.02);
        overtoneGain.gain.exponentialRampToValueAtTime(0.0001, noteAt + 0.24);
        oscillator.connect(noteGain).connect(master);
        overtone.connect(overtoneGain).connect(master);
        oscillator.start(noteAt);
        overtone.start(noteAt);
        oscillator.stop(noteAt + 0.44);
        overtone.stop(noteAt + 0.26);
      });

      // Petit pulse rond à la fin de la séquence.
      const pulseAt = startAt + 0.96;
      const pulse = context.createOscillator();
      const pulseGain = context.createGain();
      pulse.type = "sine";
      pulse.frequency.setValueAtTime(360, pulseAt);
      pulse.frequency.exponentialRampToValueAtTime(245, pulseAt + 0.12);
      pulseGain.gain.setValueAtTime(0.0001, pulseAt);
      pulseGain.gain.exponentialRampToValueAtTime(0.065, pulseAt + 0.015);
      pulseGain.gain.exponentialRampToValueAtTime(0.0001, pulseAt + 0.14);
      pulse.connect(pulseGain).connect(master);
      pulse.start(pulseAt);
      pulse.stop(pulseAt + 0.15);
    } catch {
      startedRef.current = false;
      setNeedsGesture(true);
    }
  }, []);

  const play = useCallback(async (fromGesture: boolean) => {
    if (!enabledRef.current || mutedRef.current || disposedRef.current) return;
    if (startedRef.current) {
      if (fromGesture && contextRef.current?.state !== "running") {
        void contextRef.current?.resume().catch(() => {});
      }
      if (fromGesture && audioRef.current) {
        void audioRef.current.play().then(() => setNeedsGesture(false)).catch(() => {});
      }
      return;
    }
    startedRef.current = true;

    if (audioSrc) {
      const audio = new Audio(audioSrc);
      audio.preload = "auto";
      audio.volume = 0.62;
      audio.muted = mutedRef.current;
      audioRef.current = audio;
      try {
        await audio.play();
        setNeedsGesture(false);
        return;
      } catch (error) {
        audioRef.current = null;
        if (isAutoplayBlock(error) && !fromGesture) {
          startedRef.current = false;
          setNeedsGesture(true);
          return;
        }
      }
    }

    await playSynthesizedJingle();
  }, [audioSrc, playSynthesizedJingle]);

  useEffect(() => {
    disposedRef.current = false;
    if (enabled && !mutedRef.current) void play(false);
    return () => {
      disposedRef.current = true;
      startedRef.current = false;
      audioRef.current?.pause();
      audioRef.current = null;
      const context = contextRef.current;
      contextRef.current = null;
      masterGainRef.current = null;
      if (context && context.state !== "closed") void context.close();
    };
  }, [enabled, play]);

  const onUserGesture = useCallback(() => {
    if (!enabledRef.current || mutedRef.current || disposedRef.current) return;
    if (contextRef.current?.state !== "running") {
      void contextRef.current?.resume().catch(() => {});
    }
    if (needsGesture) void play(true);
  }, [needsGesture, play]);

  const toggleMuted = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (audioRef.current) audioRef.current.muted = nextMuted;
    if (masterGainRef.current && contextRef.current) {
      masterGainRef.current.gain.setTargetAtTime(nextMuted ? 0 : 1, contextRef.current.currentTime, 0.025);
    }
    if (!nextMuted) void play(true);
  }, [play]);

  return { muted, needsGesture, onUserGesture, toggleMuted };
}
