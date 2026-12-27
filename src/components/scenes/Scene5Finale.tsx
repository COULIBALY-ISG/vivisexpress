import { ArrowUpRight, Check, Download, Heart, Sparkles } from 'lucide-react';
import { interpolate } from 'remotion';
import {
  Backdrop,
  C,
  frameSpring,
  Logo,
  SceneTopline,
  useSceneFrame,
} from './scene-shared';

const confetti = Array.from({ length: 32 }, (_, index) => ({
  x: 58 + ((index * 137) % 965),
  y: 320 + ((index * 83) % 1060),
  delay: (index * 7) % 35,
  color: [C.green, C.yellow, '#74D9BD', '#FF8C62'][index % 4],
  size: 9 + (index % 4) * 3,
  round: index % 3 === 0,
}));

export const Scene5Finale = () => {
  const { frame, fps } = useSceneFrame();
  const success = frameSpring(frame, 3, fps);
  const logo = frameSpring(frame, 25, fps);
  const cta = frameSpring(frame, 56, fps);
  const pulse = 1 + Math.sin(frame / 5) * 0.035;
  const shine = interpolate(frame, [55, 105, 149], [0.2, 1, 0.8]);

  return (
    <Backdrop>
      <SceneTopline label="C’est livré !" />
      <div style={{ position: 'absolute', top: 260, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
        <div
          style={{
            width: 310,
            height: 310,
            borderRadius: 110,
            display: 'grid',
            placeItems: 'center',
            background: C.green,
            color: C.white,
            transform: `scale(${success}) rotate(${(1 - success) * -24}deg)`,
            boxShadow: '0 32px 90px rgba(0,160,130,.28)',
          }}
        >
          <Check size={160} strokeWidth={4.5} />
        </div>
      </div>
      {confetti.map((piece, index) => {
        const progress = frameSpring(frame, 4 + piece.delay, fps);
        const drift = Math.sin((frame + index * 11) / 8) * 28;
        return (
          <div
            key={`${piece.x}-${piece.y}`}
            style={{
              position: 'absolute',
              left: piece.x,
              top: piece.y + (1 - progress) * -110 + drift,
              width: piece.size,
              height: piece.round ? piece.size : piece.size * 1.8,
              borderRadius: piece.round ? '50%' : 5,
              background: piece.color,
              opacity: progress * 0.8,
              transform: `rotate(${frame * 3 + index * 31}deg)`,
            }}
          />
        );
      })}
      <div
        style={{
          position: 'absolute',
          top: 640,
          left: 70,
          right: 70,
          textAlign: 'center',
          opacity: success,
          transform: `translateY(${(1 - success) * 40}px)`,
        }}
      >
        <div style={{ fontSize: 58, fontWeight: 950, letterSpacing: -2.5, color: C.ink }}>Commande livrée !</div>
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: C.greenDark, fontSize: 29, fontWeight: 800 }}>
          Bon appétit <span style={{ color: '#F97316' }}>😋</span>
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          top: 890,
          left: 80,
          right: 80,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          opacity: logo,
          transform: `translateY(${(1 - logo) * 55}px)`,
        }}
      >
        <Logo />
        <h2 style={{ margin: '28px 0 0', textAlign: 'center', fontSize: 41, lineHeight: 1.23, letterSpacing: -1.1, fontWeight: 850, color: C.ink }}>
          Vos meilleurs plats livrés
          <br />
          chez vous en un clic
        </h2>
        <div style={{ marginTop: 21, display: 'flex', alignItems: 'center', gap: 10, color: C.slate, fontSize: 20, fontWeight: 700 }}>
          <Heart size={20} fill="#F97316" color="#F97316" /> Fait avec amour à Korhogo
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 112,
          right: 112,
          bottom: 175,
          height: 112,
          borderRadius: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 15,
          color: C.white,
          background: C.green,
          boxShadow: '0 22px 50px rgba(0,160,130,.27)',
          fontSize: 27,
          fontWeight: 900,
          transform: `scale(${cta * pulse})`,
          opacity: cta,
        }}
      >
        <Download size={28} strokeWidth={2.8} /> Téléchargez l’application <ArrowUpRight size={25} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 94, textAlign: 'center', color: C.slate, fontSize: 17, fontWeight: 700, opacity: shine }}>
        <Sparkles size={17} style={{ verticalAlign: -3, marginRight: 7 }} color={C.yellow} fill={C.yellow} />
        VIVIS • Vos envies, tout près de vous
      </div>
    </Backdrop>
  );
};
