import { Bike, Check, MapPin, Navigation2, Radio } from 'lucide-react';
import { interpolate } from 'remotion';
import {
  Backdrop,
  C,
  FloatingCaption,
  frameSpring,
  SceneTopline,
  useSceneFrame,
} from './scene-shared';

const streetLines = [
  'M40 170 H920', 'M40 300 H920', 'M40 450 H920', 'M40 610 H920', 'M40 780 H920', 'M40 950 H920',
  'M150 50 V1160', 'M330 50 V1160', 'M500 50 V1160', 'M690 50 V1160', 'M850 50 V1160',
];

export const Scene4Delivery = () => {
  const { frame, fps } = useSceneFrame();
  const entrance = frameSpring(frame, 0, fps);
  const travel = interpolate(frame, [22, 132], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const bikeX = interpolate(travel, [0, 0.2, 0.42, 0.62, 0.82, 1], [205, 310, 480, 590, 735, 800]);
  const bikeY = interpolate(travel, [0, 0.2, 0.42, 0.62, 0.82, 1], [870, 800, 830, 690, 600, 510]);
  const dash = 1 - travel;

  return (
    <Backdrop>
      <SceneTopline label="Livraison en direct" />
      <div style={{ position: 'absolute', top: 178, left: 80, right: 80, textAlign: 'center' }}>
        <div style={{ color: C.green, fontSize: 22, fontWeight: 850, letterSpacing: 2 }}>DU MAQUIS À CHEZ VOUS</div>
        <h2 style={{ margin: '12px 0 0', fontSize: 55, lineHeight: 1.1, letterSpacing: -2, fontWeight: 900 }}>Votre livreur est en route.</h2>
      </div>
      <FloatingCaption
        style={{
          top: 322,
          left: 76,
          right: 76,
          minHeight: 120,
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          transform: `translateY(${(1 - entrance) * -65}px)`,
          opacity: entrance,
          zIndex: 4,
        }}
      >
        <div style={{ width: 60, height: 60, borderRadius: 19, display: 'grid', placeItems: 'center', background: C.greenLight, color: C.green }}>
          <Bike size={30} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 19, fontWeight: 900 }}>Votre livreur VIVIS est en route</div>
          <div style={{ marginTop: 5, fontSize: 16, color: C.slate }}>Arrivée estimée dans 12 min</div>
        </div>
        <div style={{ padding: '10px 14px', borderRadius: 15, background: '#FFF3D8', color: '#966000', fontSize: 15, fontWeight: 850 }}>12 min</div>
      </FloatingCaption>

      <div
        style={{
          position: 'absolute',
          left: 55,
          top: 490,
          width: 970,
          height: 1240,
          borderRadius: 42,
          overflow: 'hidden',
          background: '#ECF4F0',
          border: '10px solid white',
          boxShadow: '0 30px 85px rgba(15,23,42,.14)',
          transform: `translateY(${(1 - entrance) * 100}px) rotate(-1deg)`,
          opacity: entrance,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #EAF4EF, #F7F8F4)' }} />
        <svg width="970" height="1240" viewBox="0 0 970 1240" style={{ position: 'absolute', inset: 0 }}>
          <g stroke="#D3E1DA" strokeWidth="18" strokeLinecap="round" opacity="0.88">
            {streetLines.map((path) => <path key={path} d={path} fill="none" />)}
          </g>
          <g stroke="#F8FAFC" strokeWidth="5" strokeDasharray="12 14" strokeLinecap="round" opacity="0.9">
            {streetLines.map((path) => <path key={`dash-${path}`} d={path} fill="none" />)}
          </g>
          <g fill="#DCECE5" opacity="0.9">
            <rect x="190" y="105" width="100" height="112" rx="18" />
            <rect x="360" y="345" width="105" height="78" rx="16" />
            <rect x="560" y="145" width="104" height="105" rx="20" />
            <rect x="730" y="355" width="80" height="110" rx="18" />
            <rect x="165" y="510" width="125" height="90" rx="17" />
            <rect x="520" y="880" width="120" height="88" rx="20" />
            <rect x="745" y="995" width="95" height="88" rx="18" />
          </g>
          <path d="M205 870 C285 780 325 775 405 820 S545 755 590 690 S690 600 735 600 S775 545 800 510" fill="none" stroke="rgba(0,160,130,.18)" strokeWidth="30" strokeLinecap="round" />
          <path d="M205 870 C285 780 325 775 405 820 S545 755 590 690 S690 600 735 600 S775 545 800 510" fill="none" stroke={C.green} strokeWidth="10" strokeLinecap="round" strokeDasharray="1400" strokeDashoffset={1400 * dash} />
          <circle cx="205" cy="870" r="29" fill={C.white} stroke={C.green} strokeWidth="8" />
          <circle cx="205" cy="870" r="9" fill={C.green} />
          <path d="M800 467 C775 467 755 487 755 512 C755 548 800 585 800 585 C800 585 845 548 845 512 C845 487 825 467 800 467Z" fill={C.green} />
          <circle cx="800" cy="512" r="15" fill={C.white} />
        </svg>
        <div style={{ position: 'absolute', left: 142, top: 890, padding: '11px 15px', borderRadius: 14, color: C.greenDark, background: C.white, boxShadow: '0 8px 18px rgba(15,23,42,.09)', fontSize: 15, fontWeight: 850 }}>Restaurant</div>
        <div style={{ position: 'absolute', left: 718, top: 570, padding: '11px 15px', borderRadius: 14, color: C.ink, background: C.white, boxShadow: '0 8px 18px rgba(15,23,42,.09)', fontSize: 15, fontWeight: 850 }}>Vous êtes ici</div>
        <div
          style={{
            position: 'absolute',
            left: bikeX - 41,
            top: bikeY - 41,
            width: 82,
            height: 82,
            display: 'grid',
            placeItems: 'center',
            borderRadius: 28,
            background: C.green,
            color: C.white,
            transform: `rotate(${frame > 22 ? 8 : -5}deg)`,
            boxShadow: '0 11px 30px rgba(0,160,130,.35)',
            zIndex: 3,
          }}
        >
          <Bike size={39} strokeWidth={2.6} />
        </div>
        <div style={{ position: 'absolute', left: 28, bottom: 26, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 17, background: C.white, color: C.slate, fontSize: 14, fontWeight: 750 }}>
          <Radio size={18} color={C.green} /> Carte de Korhogo • suivi en temps réel
        </div>
      </div>
      <div style={{ position: 'absolute', right: 82, bottom: 76, display: 'flex', alignItems: 'center', gap: 11, color: C.greenDark, fontSize: 18, fontWeight: 850, opacity: travel > 0.72 ? 1 : 0 }}>
        {travel >= 1 ? <Check size={21} /> : <Navigation2 size={21} />} Tracé GPS actualisé
      </div>
    </Backdrop>
  );
};
