import { ArrowRight, Bike, MapPin, Search, Utensils } from 'lucide-react';
import { Sequence, interpolate } from 'remotion';
import {
  appear,
  Backdrop,
  C,
  frameSpring,
  Logo,
  PhoneFrame,
  SceneTopline,
  useSceneFrame,
} from './scene-shared';

const categories = [
  { title: 'Maquis & Restaurants', detail: 'Les saveurs du quartier', icon: '🍲', color: '#E7F7F2' },
  { title: 'Fast-Food', detail: 'Rapide et gourmand', icon: '🍔', color: '#FFF3D8' },
  { title: 'Garbadromes', detail: 'Le garba comme on aime', icon: '🐟', color: '#EAF1FF' },
  { title: 'Choukouya & Braisseries', detail: 'Grillé à la perfection', icon: '🔥', color: '#FFE8DF' },
];

export const Scene1Intro = () => {
  const { frame, fps } = useSceneFrame();
  const title = frameSpring(frame, 4, fps);
  const phone = frameSpring(frame, 18, fps);
  const helloGlow = interpolate(frame, [0, 30, 60, 90, 119], [0.5, 1, 0.72, 1, 0.7]);

  return (
    <Backdrop>
      <SceneTopline label="Korhogo • Côte d’Ivoire" />
      <div
        style={{
          position: 'absolute',
          top: 190,
          left: 78,
          right: 78,
          textAlign: 'center',
          transform: `translateY(${(1 - title) * 42}px) scale(${0.92 + title * 0.08})`,
          opacity: title,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            padding: '12px 20px',
            borderRadius: 999,
            background: C.white,
            color: C.greenDark,
            fontSize: 22,
            fontWeight: 800,
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
          }}
        >
          <MapPin size={23} fill={C.green} color={C.green} />
          Votre ville, vos envies
        </div>
        <h1
          style={{
            margin: '24px 0 0',
            fontSize: 66,
            lineHeight: 1.12,
            letterSpacing: -2.8,
            fontWeight: 900,
            color: C.ink,
          }}
        >
          Envie d’un bon plat
          <br />
          <span style={{ color: C.green }}>à Korhogo ?</span>
        </h1>
      </div>

      <Sequence from={18} durationInFrames={102}>
        <PhoneFrame
          style={{
            left: 180,
            top: 575,
            transform: `translateY(${(1 - phone) * 170}px) rotate(${(1 - phone) * 5 - 2}deg)`,
            opacity: phone,
          }}
        >
          <div style={{ padding: '38px 30px 30px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Logo compact />
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  display: 'grid',
                  placeItems: 'center',
                  background: C.white,
                  color: C.green,
                }}
              >
                <Bike size={25} />
              </div>
            </div>
            <div style={{ marginTop: 35, fontSize: 31, fontWeight: 850, color: C.ink }}>
              Bonjour 👋
            </div>
            <div style={{ marginTop: 8, fontSize: 19, color: C.slate }}>Qu’est-ce qui vous ferait plaisir ?</div>
            <div
              style={{
                marginTop: 22,
                height: 58,
                borderRadius: 18,
                background: C.white,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '0 18px',
                color: '#94A3B8',
                fontSize: 17,
              }}
            >
              <Search size={20} /> Rechercher un plat ou un maquis
            </div>
            <div style={{ marginTop: 26, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 25, fontWeight: 850 }}>Explorer les catégories</span>
              <ArrowRight size={22} color={C.green} />
            </div>
            <div style={{ display: 'grid', gap: 13, marginTop: 16 }}>
              {categories.map((item, index) => {
                const entrance = frameSpring(frame - 18, 15 + index * 7, fps);
                return (
                  <div
                    key={item.title}
                    style={{
                      height: 119,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 18,
                      padding: '0 18px',
                      borderRadius: 22,
                      background: C.white,
                      transform: `translateX(${(1 - entrance) * 100}px)`,
                      opacity: entrance,
                    }}
                  >
                    <div
                      style={{
                        width: 76,
                        height: 76,
                        borderRadius: 20,
                        background: item.color,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 39,
                      }}
                    >
                      {item.icon}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 22, fontWeight: 820, color: C.ink }}>{item.title}</div>
                      <div style={{ marginTop: 4, fontSize: 16, color: C.slate }}>{item.detail}</div>
                    </div>
                    {index === 3 && <Utensils size={21} color={C.green} />}
                  </div>
                );
              })}
            </div>
          </div>
          <div
            style={{
              position: 'absolute',
              left: 30,
              right: 30,
              bottom: 18,
              height: 5,
              borderRadius: 9,
              background: C.ink,
              opacity: 0.14,
            }}
          />
        </PhoneFrame>
      </Sequence>
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          bottom: 66,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          color: C.greenDark,
          fontSize: 25,
          fontWeight: 800,
          opacity: 0.68 + helloGlow * 0.2,
        }}
      >
        <span style={{ color: C.yellow, fontSize: 30 }}>✦</span> Vos envies locales, en un clic
      </div>
      <div style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>{appear(frame, 0, 1)}</div>
    </Backdrop>
  );
};
