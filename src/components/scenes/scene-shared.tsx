import type { CSSProperties, ReactNode } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export const C = {
  bg: '#F8FAFC',
  green: '#00A082',
  greenDark: '#007E68',
  greenLight: '#DFF7F0',
  yellow: '#FFC244',
  ink: '#0F172A',
  slate: '#64748B',
  line: '#E2E8F0',
  white: '#FFFFFF',
};

export const frameSpring = (frame: number, delay = 0, fps = 30) =>
  spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: { damping: 14, stiffness: 120 },
  });

export const appear = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

export const useSceneFrame = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { frame, fps };
};

export const Backdrop = ({ children }: { children: ReactNode }) => {
  const { frame } = useSceneFrame();
  const drift = Math.sin(frame / 30) * 18;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: C.bg,
        color: C.ink,
        fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          position: 'absolute',
          width: 720,
          height: 720,
          borderRadius: '50%',
          top: -300 + drift,
          left: -260,
          background: 'rgba(0, 160, 130, 0.10)',
          filter: 'blur(100px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 680,
          height: 680,
          borderRadius: '50%',
          bottom: -300 - drift,
          right: -260,
          background: 'rgba(255, 194, 68, 0.15)',
          filter: 'blur(100px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.22,
          backgroundImage: 'radial-gradient(#94A3B8 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'linear-gradient(to bottom, black, transparent 72%)',
        }}
      />
      {children}
    </div>
  );
};

export const Logo = ({ compact = false }: { compact?: boolean }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 10 : 16 }}>
    <div
      style={{
        width: compact ? 50 : 72,
        height: compact ? 50 : 72,
        borderRadius: compact ? 16 : 22,
        background: C.green,
        display: 'grid',
        placeItems: 'center',
        boxShadow: '0 12px 30px rgba(0, 160, 130, 0.24)',
      }}
    >
      <span
        style={{
          color: C.white,
          fontSize: compact ? 26 : 38,
          fontWeight: 950,
          letterSpacing: -2,
          lineHeight: 1,
        }}
      >
        V
      </span>
    </div>
    <span
      style={{
        color: C.ink,
        fontSize: compact ? 26 : 42,
        fontWeight: 950,
        letterSpacing: compact ? 1 : 2,
      }}
    >
      VIVIS
    </span>
  </div>
);

export const SceneTopline = ({ label }: { label: string }) => (
  <div
    style={{
      position: 'absolute',
      top: 82,
      left: 80,
      right: 80,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
    }}
  >
    <Logo compact />
    <div
      style={{
        padding: '14px 22px',
        borderRadius: 999,
        background: C.white,
        color: C.greenDark,
        fontWeight: 750,
        fontSize: 20,
        boxShadow: '0 8px 28px rgba(15, 23, 42, 0.06)',
      }}
    >
      {label}
    </div>
  </div>
);

export const PhoneFrame = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <div
    style={{
      position: 'absolute',
      width: 720,
      height: 1220,
      borderRadius: 78,
      padding: 16,
      background: '#111827',
      boxShadow: '0 42px 100px rgba(15, 23, 42, 0.24), 0 8px 20px rgba(15, 23, 42, 0.12)',
      ...style,
    }}
  >
    <div
      style={{
        position: 'absolute',
        top: 22,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 150,
        height: 28,
        zIndex: 4,
        borderRadius: 30,
        background: '#111827',
      }}
    />
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        borderRadius: 64,
        background: '#F8FAFC',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 20,
          left: 34,
          right: 34,
          zIndex: 3,
          display: 'flex',
          justifyContent: 'space-between',
          color: C.ink,
          fontSize: 17,
          fontWeight: 800,
        }}
      >
        <span>9:41</span>
        <span>● ● ▰</span>
      </div>
      <div style={{ position: 'absolute', inset: '54px 0 0' }}>{children}</div>
    </div>
  </div>
);

export const FloatingCaption = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: CSSProperties;
}) => (
  <div
    style={{
      position: 'absolute',
      borderRadius: 28,
      padding: '24px 30px',
      background: C.white,
      boxShadow: '0 18px 55px rgba(15, 23, 42, 0.13)',
      ...style,
    }}
  >
    {children}
  </div>
);
