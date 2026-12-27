import { BellRing, Check, ChefHat, Clock3, Flame, PackageCheck, Utensils } from 'lucide-react';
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

export const Scene3Preparation = () => {
  const { frame, fps } = useSceneFrame();
  const entrance = frameSpring(frame, 4, fps);
  const progress = interpolate(frame, [20, 92], [5, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const notificationPulse = 1 + Math.sin(frame / 5) * 0.025;
  const stageCooked = frame >= 47;
  const stagePacked = frame >= 94;

  return (
    <Backdrop>
      <SceneTopline label="Partenaire VIVIS" />
      <div style={{ position: 'absolute', top: 180, left: 90, right: 90, textAlign: 'center' }}>
        <div style={{ color: C.green, fontSize: 22, fontWeight: 850, letterSpacing: 2 }}>EN COULISSES</div>
        <h2 style={{ margin: '12px 0 0', fontSize: 55, lineHeight: 1.1, letterSpacing: -2, fontWeight: 900 }}>
          Votre plat prend vie.
        </h2>
      </div>
      <Sequence from={5} durationInFrames={145}>
        <PhoneFrame
          style={{
            left: 180,
            top: 390,
            transform: `translateY(${(1 - entrance) * 110}px) rotate(2deg)`,
            opacity: entrance,
          }}
        >
          <div style={{ padding: '40px 32px', background: '#F9FBFC', minHeight: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 16, color: C.slate, fontWeight: 750 }}>ESPACE PARTENAIRE</div>
                <div style={{ marginTop: 7, fontSize: 28, fontWeight: 900 }}>Chez Tantie Awa</div>
              </div>
              <div style={{ width: 54, height: 54, background: C.greenLight, color: C.green, display: 'grid', placeItems: 'center', borderRadius: 18 }}>
                <Utensils size={26} />
              </div>
            </div>
            <div style={{ marginTop: 32, padding: 20, borderRadius: 23, background: C.white, boxShadow: '0 8px 26px rgba(15,23,42,.05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.slate, fontSize: 16, fontWeight: 750 }}>
                <Clock3 size={18} /> COMMANDE À PRÉPARER
              </div>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 31, fontWeight: 900 }}>#104</div>
                <span style={{ padding: '8px 13px', borderRadius: 12, background: '#FFF4D6', color: '#9A6200', fontSize: 14, fontWeight: 850 }}>À L’INSTANT</span>
              </div>
              <div style={{ marginTop: 19, borderTop: `1px solid ${C.line}`, paddingTop: 18 }}>
                <div style={{ fontSize: 21, fontWeight: 850 }}>Choukouya de mouton</div>
                <div style={{ marginTop: 5, color: C.slate, fontSize: 16 }}>+ Alloco • quantité 1</div>
                <div style={{ marginTop: 14, fontSize: 16, color: C.slate }}>Note : piment à part, s’il vous plaît</div>
              </div>
            </div>
            <div style={{ marginTop: 24, padding: 21, borderRadius: 23, background: C.white, boxShadow: '0 8px 26px rgba(15,23,42,.05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ChefHat color={C.green} size={24} />
                <span style={{ fontSize: 20, fontWeight: 850 }}>Suivi de préparation</span>
              </div>
              <div style={{ marginTop: 22, height: 12, borderRadius: 99, background: '#E8EEF2', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', borderRadius: 99, background: `linear-gradient(90deg, ${C.green}, #4CD4B0)` }} />
              </div>
              <div style={{ marginTop: 15, display: 'flex', justifyContent: 'space-between' }}>
                <div style={{ textAlign: 'center', width: 110 }}>
                  <div style={{ margin: '0 auto 8px', width: 54, height: 54, borderRadius: 17, display: 'grid', placeItems: 'center', background: C.greenLight, color: C.green }}>
                    <Flame size={26} fill={C.green} />
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 800 }}>En cuisine</span>
                </div>
                <div style={{ textAlign: 'center', width: 110, opacity: stagePacked ? 1 : 0.45 }}>
                  <div style={{ margin: '0 auto 8px', width: 54, height: 54, borderRadius: 17, display: 'grid', placeItems: 'center', background: stagePacked ? C.greenLight : '#F1F5F9', color: C.green }}>
                    <PackageCheck size={26} />
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 800 }}>Bien emballé</span>
                </div>
              </div>
            </div>
            <div style={{ marginTop: 20, height: 66, borderRadius: 18, background: C.green, color: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, fontSize: 19, fontWeight: 850 }}>
              {stagePacked ? <Check size={21} /> : <Flame size={21} />} {stagePacked ? 'Commande prête' : 'En préparation en cuisine'}
            </div>
          </div>
        </PhoneFrame>
      </Sequence>
      <FloatingCaption
        style={{
          top: 310,
          left: 70,
          right: 70,
          minHeight: 120,
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          transform: `translateY(${(1 - entrance) * -55}px) scale(${notificationPulse})`,
          opacity: entrance,
          zIndex: 5,
        }}
      >
        <div style={{ width: 60, height: 60, borderRadius: 20, display: 'grid', placeItems: 'center', background: '#FFF3D8', color: '#C47B00' }}>
          <BellRing size={29} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 22, fontWeight: 900 }}>Nouvelle commande #104</div>
          <div style={{ marginTop: 5, fontSize: 16, color: C.slate }}>Choukouya + alloco • reçue à l’instant</div>
        </div>
        <div style={{ width: 13, height: 13, borderRadius: 99, background: C.green, boxShadow: `0 0 0 8px ${C.greenLight}` }} />
      </FloatingCaption>
      <div
        style={{
          position: 'absolute',
          right: 70,
          bottom: 75,
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          color: C.greenDark,
          fontSize: 20,
          fontWeight: 850,
          opacity: stageCooked ? 1 : 0,
          transform: `translateY(${stageCooked ? 0 : 18}px)`,
        }}
      >
        <Check size={22} /> Le commerce prépare, VIVIS coordonne
      </div>
    </Backdrop>
  );
};
