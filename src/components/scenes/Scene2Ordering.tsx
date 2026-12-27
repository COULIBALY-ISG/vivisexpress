import { ArrowLeft, Check, ChevronRight, MousePointer2, Plus, ShoppingBag, Sparkles } from 'lucide-react';
import { Sequence, interpolate } from 'remotion';
import {
  Backdrop,
  C,
  FloatingCaption,
  frameSpring,
  PhoneFrame,
  SceneTopline,
  useSceneFrame,
} from './scene-shared';

const payments = [
  { name: 'Wave', color: '#2364F5', mark: 'W' },
  { name: 'Orange Money', color: '#F28C00', mark: 'O' },
  { name: 'MTN MoMo', color: '#FFCC00', mark: 'M' },
  { name: 'Espèces', color: '#00A082', mark: '₣' },
];

export const Scene2Ordering = () => {
  const { frame, fps } = useSceneFrame();
  const showPhone = frameSpring(frame, 0, fps);
  const added = frame >= 45;
  const payActive = frame >= 65;
  const cursorX = interpolate(frame, [0, 26, 39, 66, 95, 122], [750, 716, 610, 730, 480, 810], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cursorY = interpolate(frame, [0, 26, 39, 66, 95, 122], [640, 820, 820, 1080, 1105, 1380], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const clickScale = frame >= 35 && frame < 45 ? 0.82 : 1;
  const buttonPulse = frame > 118 ? 1 + Math.sin((frame - 118) / 3) * 0.04 : 1;

  return (
    <Backdrop>
      <SceneTopline label="Votre commande" />
      <div style={{ position: 'absolute', top: 180, left: 90, right: 90, textAlign: 'center' }}>
        <div style={{ color: C.green, fontSize: 22, fontWeight: 850, letterSpacing: 2 }}>CHOIX & PANIER</div>
        <h2 style={{ margin: '12px 0 0', fontSize: 55, lineHeight: 1.1, letterSpacing: -2, fontWeight: 900 }}>
          Une envie, un clic.
        </h2>
      </div>
      <Sequence from={0} durationInFrames={150}>
        <PhoneFrame
          style={{
            left: 180,
            top: 390,
            transform: `translateY(${(1 - showPhone) * 90}px) rotate(-1.5deg)`,
            opacity: showPhone,
          }}
        >
          <div style={{ padding: '38px 30px 26px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.slate, fontSize: 17, fontWeight: 700 }}>
              <ArrowLeft size={20} /> Choukouya & Braisseries
            </div>
            <div
              style={{
                marginTop: 24,
                height: 240,
                borderRadius: 28,
                display: 'grid',
                placeItems: 'center',
                background: 'linear-gradient(145deg, #FFE8CE, #FFCF9F)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div style={{ position: 'absolute', right: -20, top: -25, width: 160, height: 160, borderRadius: 99, background: 'rgba(255,255,255,.28)' }} />
              <div style={{ fontSize: 116, filter: 'drop-shadow(0 18px 12px rgba(113,58,18,.17))' }}>🍖</div>
              <div style={{ position: 'absolute', left: 18, top: 18, padding: '9px 14px', borderRadius: 999, background: C.white, color: C.greenDark, fontSize: 15, fontWeight: 800 }}>
                ★ 4,9 • Populaire
              </div>
            </div>
            <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 25, fontWeight: 850, color: C.ink }}>Choukouya de mouton</div>
                <div style={{ marginTop: 5, fontSize: 18, color: C.slate }}>+ Alloco • portion généreuse</div>
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: C.greenDark }}>3 500</div>
            </div>
            <div style={{ marginTop: 8, fontSize: 15, color: C.slate }}>FCFA</div>
            <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ padding: '9px 13px', borderRadius: 12, background: '#F1F5F9', fontSize: 15, fontWeight: 700 }}>🌶️ Piment à part</span>
              <span style={{ padding: '9px 13px', borderRadius: 12, background: '#F1F5F9', fontSize: 15, fontWeight: 700 }}>🔥 Bien grillé</span>
            </div>
            <div style={{ marginTop: 24, fontSize: 19, fontWeight: 850 }}>Moyen de paiement</div>
            <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {payments.map((payment, index) => {
                const selected = payActive && index === 0;
                return (
                  <div
                    key={payment.name}
                    style={{
                      height: 63,
                      borderRadius: 17,
                      border: `2px solid ${selected ? payment.color : '#E2E8F0'}`,
                      background: selected ? `${payment.color}12` : C.white,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '0 12px',
                      fontSize: 15,
                      fontWeight: 780,
                      color: C.ink,
                      transform: selected ? 'scale(1.025)' : 'scale(1)',
                    }}
                  >
                    <span style={{ width: 29, height: 29, borderRadius: 10, display: 'grid', placeItems: 'center', background: payment.color, color: payment.name === 'MTN MoMo' ? C.ink : C.white, fontSize: 14, fontWeight: 900 }}>
                      {payment.mark}
                    </span>
                    {payment.name}
                    {selected && <Check size={16} color={payment.color} style={{ marginLeft: 'auto' }} />}
                  </div>
                );
              })}
            </div>
            <div
              style={{
                marginTop: 16,
                height: 63,
                borderRadius: 19,
                background: C.green,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 11,
                color: C.white,
                fontSize: 20,
                fontWeight: 850,
                transform: `scale(${buttonPulse})`,
                boxShadow: '0 12px 28px rgba(0,160,130,.25)',
              }}
            >
              Commander <ChevronRight size={20} />
            </div>
          </div>
        </PhoneFrame>
      </Sequence>
      <div
        style={{
          position: 'absolute',
          left: cursorX,
          top: cursorY,
          transform: `scale(${clickScale}) rotate(-12deg)`,
          filter: 'drop-shadow(0 7px 7px rgba(15,23,42,.25))',
          zIndex: 8,
        }}
      >
        <MousePointer2 size={58} fill={C.ink} color={C.white} strokeWidth={1.7} />
      </div>
      <FloatingCaption
        style={{
          left: 735,
          top: 930,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          transform: `translateX(${added ? 0 : 110}px)`,
          opacity: added ? 1 : 0,
          zIndex: 6,
          padding: '17px 22px',
        }}
      >
        <div style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: 14, background: C.greenLight, color: C.green }}>
          <ShoppingBag size={22} />
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 850 }}>Ajouté au panier</div>
          <div style={{ fontSize: 14, color: C.slate }}>1 article • 3 500 FCFA</div>
        </div>
      </FloatingCaption>
      <div
        style={{
          position: 'absolute',
          top: 1010,
          left: 815,
          width: 66,
          height: 66,
          borderRadius: 22,
          background: C.yellow,
          display: 'grid',
          placeItems: 'center',
          color: C.ink,
          opacity: added ? 1 : 0,
          transform: `scale(${added ? 1 : 0.3})`,
          boxShadow: '0 12px 25px rgba(255,194,68,.4)',
        }}
      >
        <Plus size={34} strokeWidth={3} />
      </div>
      <FloatingCaption
        style={{
          right: 72,
          bottom: 76,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: C.greenDark,
          fontSize: 19,
          fontWeight: 850,
          opacity: interpolate(frame, [70, 90], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        }}
      >
        <Sparkles size={21} color={C.yellow} fill={C.yellow} /> Paiement simple et sécurisé
      </FloatingCaption>
    </Backdrop>
  );
};
