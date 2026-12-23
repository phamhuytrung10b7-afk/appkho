import React from 'react';

const SNOWFLAKES = [
  { left: '4%', size: 12, duration: '15s', delay: '0s', opacity: 0.45 },
  { left: '14%', size: 9, duration: '19s', delay: '-4s', opacity: 0.35 },
  { left: '26%', size: 14, duration: '17s', delay: '-9s', opacity: 0.4 },
  { left: '39%', size: 10, duration: '21s', delay: '-2s', opacity: 0.32 },
  { left: '53%', size: 13, duration: '16s', delay: '-7s', opacity: 0.42 },
  { left: '67%', size: 9, duration: '20s', delay: '-12s', opacity: 0.35 },
  { left: '79%', size: 14, duration: '18s', delay: '-5s', opacity: 0.45 },
  { left: '91%', size: 11, duration: '16s', delay: '-10s', opacity: 0.38 },
];

export const ChristmasSnowfall: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-40 select-none"
    >
      {SNOWFLAKES.map((flake, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          width={flake.size}
          height={flake.size}
          className="christmas-snowflake text-sky-400/70"
          style={{
            left: flake.left,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            opacity: flake.opacity,
          }}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
        </svg>
      ))}
    </div>
  );
};

export const ChristmasLightsGarland: React.FC<{ className?: string }> = ({ className = '' }) => {
  const bulbs = [
    { x: 40, y: 17, color: '#FBBF24', delay: '0s' },
    { x: 100, y: 11, color: '#EF4444', delay: '0.4s' },
    { x: 160, y: 16, color: '#34D399', delay: '0.8s' },
    { x: 220, y: 11, color: '#FDE047', delay: '1.2s' },
    { x: 280, y: 17, color: '#FB7185', delay: '0.3s' },
    { x: 340, y: 11, color: '#60A5FA', delay: '0.9s' },
    { x: 400, y: 16, color: '#FBBF24', delay: '1.4s' },
    { x: 460, y: 11, color: '#EF4444', delay: '0.6s' },
    { x: 520, y: 17, color: '#34D399', delay: '1.1s' },
    { x: 580, y: 11, color: '#FDE047', delay: '0.2s' },
    { x: 640, y: 16, color: '#FB7185', delay: '0.7s' },
    { x: 700, y: 11, color: '#60A5FA', delay: '1.3s' },
    { x: 760, y: 17, color: '#FBBF24', delay: '0.5s' },
  ];

  return (
    <div aria-hidden="true" className={`w-full overflow-hidden pointer-events-none select-none ${className}`}>
      <svg viewBox="0 0 800 28" preserveAspectRatio="none" className="w-full h-6">
        <path
          d="M0 8 Q 40 20 80 8 T 160 8 T 240 8 T 320 8 T 400 8 T 480 8 T 560 8 T 640 8 T 720 8 T 800 8"
          fill="none"
          stroke="rgba(254, 243, 199, 0.45)"
          strokeWidth="1.5"
        />
        {bulbs.map((b, i) => (
          <g key={i}>
            <circle
              cx={b.x}
              cy={b.y}
              r="7"
              fill={b.color}
              opacity="0.24"
              className="christmas-twinkle"
              style={{ animationDelay: b.delay }}
            />
            <circle
              cx={b.x}
              cy={b.y}
              r="3.4"
              fill={b.color}
              className="christmas-twinkle"
              style={{ animationDelay: b.delay }}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

export const ChristmasTreeSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none">
    <path d="M32 6l3.2 6.5 7.1 1-5.1 5 1.2 7.1L32 22.2 25.6 25.6l1.2-7.1-5.1-5 7.1-1L32 6z" fill="#FBBF24" />
    <path d="M32 15L18 31h28L32 15z" fill="#15803D" />
    <path d="M32 23L14 42h36L32 23z" fill="#166534" />
    <path d="M32 32L10 52h44L32 32z" fill="#14532D" />
    <rect x="28" y="52" width="8" height="8" rx="1.5" fill="#78350F" />
    <circle cx="27" cy="27" r="2.2" fill="#EF4444" />
    <circle cx="36" cy="34" r="2.3" fill="#FDE047" />
    <circle cx="23" cy="40" r="2.4" fill="#FB7185" />
    <circle cx="39" cy="46" r="2.4" fill="#60A5FA" />
    <circle cx="29" cy="47" r="2.2" fill="#FBBF24" />
  </svg>
);

export const HollyCornerSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg aria-hidden="true" viewBox="0 0 48 48" className={className} fill="none">
    <path
      d="M12 22c-3-7 2-14 10-12 0 6-3 11-10 12z"
      fill="#15803D"
      opacity="0.9"
    />
    <path
      d="M24 22c4-7 12-9 16-3-3 5-9 7-16 3z"
      fill="#166534"
      opacity="0.9"
    />
    <path
      d="M14 25c-7 4-9 12-3 16 5-3 7-9 3-16z"
      fill="#14532D"
      opacity="0.85"
    />
    <circle cx="19" cy="22" r="3.4" fill="#DC2626" />
    <circle cx="25" cy="25" r="3.1" fill="#EF4444" />
    <circle cx="17" cy="28" r="3" fill="#B91C1C" />
    <circle cx="18" cy="21" r="0.9" fill="#FCA5A5" />
  </svg>
);

export const ChristmasOrnamentSvg: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-8 h-8',
  color = '#DC2626',
}) => (
  <svg aria-hidden="true" viewBox="0 0 40 44" className={className} fill="none">
    <path d="M20 1v5" stroke="#FCD34D" strokeWidth="2" strokeLinecap="round" />
    <rect x="16" y="6" width="8" height="4" rx="1" fill="#F59E0B" />
    <circle cx="20" cy="24" r="14" fill={color} />
    <path d="M9 22c4 3 18 3 22 0" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
    <path d="M10 27c4 3 16 3 20 0" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
    <ellipse cx="14.5" cy="17.5" rx="3" ry="1.8" transform="rotate(-30 14.5 17.5)" fill="white" opacity="0.35" />
  </svg>
);

export const ChristmasGiftSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg aria-hidden="true" viewBox="0 0 48 48" className={className} fill="none">
    <rect x="7" y="18" width="34" height="23" rx="3.5" fill="#DC2626" />
    <rect x="5" y="13" width="38" height="7" rx="2.5" fill="#B91C1C" />
    <rect x="21" y="13" width="6" height="28" fill="#FBBF24" />
    <rect x="7" y="26" width="34" height="4.5" fill="#FBBF24" />
    <path d="M24 13c-4.5-6-11-5-11-1s6.5 2 11 1z" fill="#FDE047" />
    <path d="M24 13c4.5-6 11-5 11-1s-6.5 2-11 1z" fill="#FBBF24" />
  </svg>
);
