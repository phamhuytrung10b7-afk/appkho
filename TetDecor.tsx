import React from 'react';
import goat2027Img from './assets/tet2027/goat_2027.png';
import firecrackersTetImg from './assets/tet2027/firecrackers_tet.png';
import xuanAnKhangImg from './assets/tet2027/xuan_an_khang.png';
import hoaDaoLanternImg from './assets/tet2027/hoa_dao_lantern.png';

const BLOSSOM_PETALS = [
  { left: '5%', size: 13, duration: '15s', delay: '0s', opacity: 0.55, isApricot: true },
  { left: '16%', size: 11, duration: '19s', delay: '-4s', opacity: 0.45, isApricot: false },
  { left: '28%', size: 14, duration: '17s', delay: '-9s', opacity: 0.5, isApricot: true },
  { left: '42%', size: 10, duration: '21s', delay: '-2s', opacity: 0.4, isApricot: false },
  { left: '56%', size: 13, duration: '16s', delay: '-7s', opacity: 0.52, isApricot: true },
  { left: '70%', size: 11, duration: '20s', delay: '-11s', opacity: 0.45, isApricot: false },
  { left: '83%', size: 14, duration: '18s', delay: '-5s', opacity: 0.55, isApricot: true },
  { left: '93%', size: 11, duration: '16s', delay: '-10s', opacity: 0.45, isApricot: false },
];

export const TetBlossomFall: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-40 select-none"
    >
      {BLOSSOM_PETALS.map((petal, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          width={petal.size}
          height={petal.size}
          className="tet-petal"
          style={{
            left: petal.left,
            animationDuration: petal.duration,
            animationDelay: petal.delay,
            opacity: petal.opacity,
          }}
        >
          {petal.isApricot ? (
            <g>
              <circle cx="12" cy="6" r="3.6" fill="#FACC15" />
              <circle cx="17.7" cy="10.2" r="3.6" fill="#FDE047" />
              <circle cx="15.5" cy="16.8" r="3.6" fill="#FACC15" />
              <circle cx="8.5" cy="16.8" r="3.6" fill="#FDE047" />
              <circle cx="6.3" cy="10.2" r="3.6" fill="#FACC15" />
              <circle cx="12" cy="12" r="2.2" fill="#EA580C" />
            </g>
          ) : (
            <g>
              <circle cx="12" cy="6" r="3.5" fill="#FB7185" />
              <circle cx="17.5" cy="10.3" r="3.5" fill="#FDA4AF" />
              <circle cx="15.4" cy="16.7" r="3.5" fill="#F43F5E" />
              <circle cx="8.6" cy="16.7" r="3.5" fill="#FDA4AF" />
              <circle cx="6.5" cy="10.3" r="3.5" fill="#FB7185" />
              <circle cx="12" cy="12" r="2" fill="#FDE047" />
            </g>
          )}
        </svg>
      ))}
    </div>
  );
};

export const TetLanternGarland: React.FC<{ className?: string }> = ({ className = '' }) => {
  const lanterns = [
    { x: 55, y: 17, delay: '0s', isGold: false },
    { x: 145, y: 12, delay: '0.5s', isGold: true },
    { x: 235, y: 17, delay: '1.0s', isGold: false },
    { x: 325, y: 12, delay: '0.3s', isGold: true },
    { x: 415, y: 17, delay: '0.8s', isGold: false },
    { x: 505, y: 12, delay: '1.2s', isGold: true },
    { x: 595, y: 17, delay: '0.4s', isGold: false },
    { x: 685, y: 12, delay: '0.9s', isGold: true },
    { x: 760, y: 17, delay: '0.6s', isGold: false },
  ];

  return (
    <div aria-hidden="true" className={`w-full overflow-hidden pointer-events-none select-none ${className}`}>
      <svg viewBox="0 0 800 34" preserveAspectRatio="none" className="w-full h-7">
        <path
          d="M0 7 Q 45 19 90 7 T 180 7 T 270 7 T 360 7 T 450 7 T 540 7 T 630 7 T 720 7 T 800 7"
          fill="none"
          stroke="rgba(253, 224, 71, 0.55)"
          strokeWidth="1.6"
        />
        {lanterns.map((l, i) => (
          <g key={i} className="tet-lantern-glow" style={{ animationDelay: l.delay }}>
            <line x1={l.x} y1={l.y - 7} x2={l.x} y2={l.y - 2} stroke="#FDE047" strokeWidth="1.2" />
            <ellipse
              cx={l.x}
              cy={l.y + 4}
              rx="6.8"
              ry="7.5"
              fill={l.isGold ? '#F59E0B' : '#DC2626'}
              stroke="#FDE047"
              strokeWidth="1.1"
            />
            <rect x={l.x - 3.5} y={l.y - 3.5} width="7" height="2" rx="0.8" fill="#FDE047" />
            <rect x={l.x - 3.5} y={l.y + 10.5} width="7" height="2" rx="0.8" fill="#FDE047" />
            <line x1={l.x} y1={l.y + 12.5} x2={l.x} y2={l.y + 17} stroke="#FBBF24" strokeWidth="1.4" />
          </g>
        ))}
      </svg>
    </div>
  );
};

export const TetApricotCornerSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg aria-hidden="true" viewBox="0 0 48 48" className={className} fill="none">
    <path d="M8 8c12 4 22 12 32 24" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M18 14c-2 6-5 10-10 13" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" />
    <g transform="translate(15 11)">
      <circle cx="0" cy="-4" r="3" fill="#FACC15" />
      <circle cx="3.8" cy="-1.2" r="3" fill="#FDE047" />
      <circle cx="2.4" cy="3.2" r="3" fill="#FACC15" />
      <circle cx="-2.4" cy="3.2" r="3" fill="#FDE047" />
      <circle cx="-3.8" cy="-1.2" r="3" fill="#FACC15" />
      <circle cx="0" cy="0" r="1.8" fill="#DC2626" />
    </g>
    <g transform="translate(29 22) scale(0.9)">
      <circle cx="0" cy="-4" r="3" fill="#FB7185" />
      <circle cx="3.8" cy="-1.2" r="3" fill="#FDA4AF" />
      <circle cx="2.4" cy="3.2" r="3" fill="#FB7185" />
      <circle cx="-2.4" cy="3.2" r="3" fill="#FDA4AF" />
      <circle cx="-3.8" cy="-1.2" r="3" fill="#FB7185" />
      <circle cx="0" cy="0" r="1.7" fill="#FDE047" />
    </g>
    <g transform="translate(11 25) scale(0.75)">
      <circle cx="0" cy="-4" r="3" fill="#FDE047" />
      <circle cx="3.8" cy="-1.2" r="3" fill="#FACC15" />
      <circle cx="2.4" cy="3.2" r="3" fill="#FDE047" />
      <circle cx="-2.4" cy="3.2" r="3" fill="#FACC15" />
      <circle cx="-3.8" cy="-1.2" r="3" fill="#FDE047" />
      <circle cx="0" cy="0" r="1.6" fill="#EA580C" />
    </g>
  </svg>
);

export const TetRedEnvelopeSvg: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg aria-hidden="true" viewBox="0 0 40 44" className={className} fill="none">
    <rect x="7" y="5" width="26" height="34" rx="4" fill="#DC2626" stroke="#FDE047" strokeWidth="1.5" />
    <path d="M7 13c6.5 6 19.5 6 26 0" fill="#B91C1C" stroke="#FDE047" strokeWidth="1.4" />
    <circle cx="20" cy="18" r="5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
    <path d="M20 15.2v5.6M17.2 18h5.6" stroke="#991B1B" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="13" y="29" width="14" height="3" rx="1.5" fill="#FDE047" opacity="0.85" />
  </svg>
);

export const TetLanternSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg aria-hidden="true" viewBox="0 0 48 48" className={className} fill="none">
    <line x1="24" y1="3" x2="24" y2="9" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
    <rect x="18" y="9" width="12" height="3.5" rx="1.5" fill="#F59E0B" />
    <ellipse cx="24" cy="24" rx="13" ry="12" fill="#DC2626" stroke="#FDE047" strokeWidth="1.5" />
    <ellipse cx="24" cy="24" rx="6.5" ry="12" stroke="#FBBF24" strokeWidth="1.2" opacity="0.8" />
    <rect x="18" y="35.5" width="12" height="3.5" rx="1.5" fill="#F59E0B" />
    <line x1="24" y1="39" x2="24" y2="46" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
    <line x1="21" y1="39" x2="20" y2="45" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="27" y1="39" x2="28" y2="45" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const TetGoatMascotImg: React.FC<{ className?: string; alt?: string }> = ({
  className = 'w-16 h-16',
  alt = 'Linh vật Tết Đinh Mùi 2027',
}) => (
  <img
    src={goat2027Img}
    alt={alt}
    draggable={false}
    className={`object-contain select-none pointer-events-none drop-shadow-md ${className}`}
  />
);

export const TetFirecrackersImg: React.FC<{ className?: string; alt?: string }> = ({
  className = 'w-12 h-14',
  alt = 'Pháo Tết may mắn Đinh Mùi 2027',
}) => (
  <img
    src={firecrackersTetImg}
    alt={alt}
    draggable={false}
    className={`object-contain select-none pointer-events-none drop-shadow-md ${className}`}
  />
);

export const TetXuanAnKhangImg: React.FC<{ className?: string; alt?: string }> = ({
  className = 'w-20 h-44',
  alt = 'Xuân An Khang Đinh Mùi 2027',
}) => (
  <img
    src={xuanAnKhangImg}
    alt={alt}
    draggable={false}
    className={`object-cover select-none pointer-events-none rounded-xl shadow-md border border-amber-300/60 ${className}`}
  />
);

export const TetHoaDaoLanternImg: React.FC<{ className?: string; alt?: string }> = ({
  className = 'w-32 h-20',
  alt = 'Cành hoa đào và đèn lồng Tết 2027',
}) => (
  <img
    src={hoaDaoLanternImg}
    alt={alt}
    draggable={false}
    className={`object-cover select-none pointer-events-none ${className}`}
  />
);
