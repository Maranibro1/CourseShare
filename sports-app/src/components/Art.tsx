import { SPORT_BY_ID, type Sport, type SportId } from '../data/sports';
import type { ProductKind } from '../lib/types';

/** Sport artwork (scenes and field backgrounds) drawn in SVG, so it needs no download. */
export function SportArt({ sport, variant }: { sport: SportId; variant: number }) {
  const s = SPORT_BY_ID[sport];
  const bgs = [
    [s.color, '#14102E'],
    ['#6C4BFF', s.color],
    [s.color, '#FF4FA3'],
    ['#14102E', s.color],
  ];
  const [a, b] = bgs[variant % bgs.length];
  const id = `g-${sport}-${variant}`;
  return (
    <svg viewBox="0 0 400 300" className="post-media" role="img" aria-label={`${s.name} highlight`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#${id})`} />
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={i} x={-60 + i * 70} y="-20" width="18" height="360" fill="#fff" opacity="0.06" transform={`rotate(20 ${i * 70} 150)`} />
      ))}
      <circle cx={variant % 2 ? 300 : 110} cy="120" r="90" fill="#fff" opacity="0.1" />
      <text x="200" y="185" textAnchor="middle" fontSize="120">
        {s.emoji}
      </text>
      <text x="20" y="280" fontFamily="Fredoka One, sans-serif" fontSize="22" fill="#fff" opacity="0.9">
        {['GAME DAY', 'HIGHLIGHT', 'TRAINING', 'WIN!'][variant % 4]}
      </text>
    </svg>
  );
}

/** Product pictures drawn in the store's colours. */
export function ProductArt({ kind, colors, photo }: { kind: ProductKind; colors: [string, string]; photo?: string }) {
  if (photo) return <img src={photo} alt="" />;
  const [c, d] = colors;
  return (
    <svg viewBox="0 0 100 100" style={{ background: `linear-gradient(145deg, ${c}22, ${c}55)` }}>
      {kind === 'jersey' && (
        <g>
          <path d="M30 20l12-6h16l12 6 14 14-10 10-6-5v45H32V39l-6 5-10-10z" fill={c} stroke={d} strokeWidth="2" />
          <path d="M42 14c2 5 14 5 16 0" stroke={d} strokeWidth="3" fill="none" />
          <text x="50" y="66" textAnchor="middle" fontFamily="Fredoka One" fontSize="20" fill={d}>
            10
          </text>
        </g>
      )}
      {kind === 'shorts' && <path d="M26 28h48l6 46H56l-6-22-6 22H20z" fill={c} stroke={d} strokeWidth="2" />}
      {kind === 'hoodie' && (
        <g>
          <path d="M28 26c4-10 40-10 44 0l14 16-8 8-6-5v42H28V45l-6 5-8-8z" fill={c} stroke={d} strokeWidth="2" />
          <path d="M38 22c0 12 24 12 24 0" fill={d} opacity="0.5" />
          <rect x="38" y="62" width="24" height="12" rx="3" fill={d} opacity="0.35" />
        </g>
      )}
      {kind === 'cap' && (
        <g>
          <path d="M22 60c0-22 14-32 28-32s28 10 28 32z" fill={c} stroke={d} strokeWidth="2" />
          <path d="M50 60h36c0 6-14 8-36 8z" fill={d} />
          <circle cx="50" cy="28" r="3" fill={d} />
        </g>
      )}
      {kind === 'scarf' && (
        <g>
          <path d="M18 34h64v16H18z" fill={c} />
          <path d="M18 34h10v16H18zM38 34h10v16H38zM58 34h10v16H58z" fill={d} />
          <path d="M62 50h14v30H62z" fill={c} />
          <path d="M62 80h14M64 84v4M68 84v4M72 84v4" stroke={d} strokeWidth="2" />
        </g>
      )}
      {kind === 'ball' && (
        <g>
          <circle cx="50" cy="50" r="30" fill="#fff" stroke={c} strokeWidth="4" />
          <path d="M50 30l10 8-4 12H44l-4-12z" fill={c} />
          <path d="M34 66c6-2 10 0 12 4M66 66c-6-2-10 0-12 4" stroke={d} strokeWidth="2" fill="none" />
        </g>
      )}
      {kind === 'bottle' && (
        <g>
          <rect x="38" y="26" width="24" height="58" rx="10" fill={c} stroke={d} strokeWidth="2" />
          <rect x="43" y="16" width="14" height="12" rx="3" fill={d} />
          <rect x="38" y="48" width="24" height="12" fill={d} opacity="0.35" />
        </g>
      )}
      {kind === 'card' && (
        <g>
          <rect x="30" y="16" width="40" height="64" rx="7" fill={c} stroke={d} strokeWidth="2" />
          <circle cx="50" cy="40" r="10" fill={d} />
          <rect x="38" y="58" width="24" height="4" rx="2" fill={d} />
        </g>
      )}
    </svg>
  );
}

/** The playing surface for lineups. */
export function FieldBackground({ sport }: { sport: Sport }) {
  const lines = { stroke: '#fff', strokeWidth: 0.6, fill: 'none', opacity: 0.75 };
  switch (sport.field) {
    case 'court':
      if (sport.id === 'handball') {
        return (
          <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
            <rect width="72" height="100" fill="#2F6FD6" />
            <rect x="3" y="3" width="66" height="94" fill="#3A80E8" />
            <rect x="3" y="3" width="66" height="94" {...lines} />
            <path d="M3 50h66" {...lines} />
            <path d="M14 3a22 18 0 0 0 44 0" fill="#FFB347" opacity="0.55" />
            <path d="M14 97a22 18 0 0 1 44 0" fill="#FFB347" opacity="0.55" />
            <path d="M8 3a28 26 0 0 0 56 0M8 97a28 26 0 0 1 56 0" {...lines} strokeDasharray="2 2" />
          </svg>
        );
      }
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#E89B52" />
          {Array.from({ length: 12 }).map((_, i) => (
            <rect key={i} x={i * 6} width="6" height="100" fill={i % 2 ? '#E2914A' : '#EAA05A'} />
          ))}
          <rect x="3" y="3" width="66" height="94" {...lines} />
          <path d="M3 50h66" {...lines} />
          <circle cx="36" cy="50" r="7" {...lines} />
          <rect x="24" y="3" width="24" height="22" {...lines} />
          <path d="M8 3v8a28 28 0 0 0 56 0V3" {...lines} />
          <rect x="24" y="75" width="24" height="22" {...lines} />
        </svg>
      );
    case 'volley':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#3D8BFF" />
          <rect x="6" y="6" width="60" height="88" fill="#F2A65A" />
          <rect x="6" y="6" width="60" height="88" {...lines} />
          <path d="M6 50h60" stroke="#fff" strokeWidth="1.4" />
          <path d="M6 36h60M6 64h60" {...lines} />
        </svg>
      );
    case 'tennis':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#3A7D44" />
          <rect x="10" y="6" width="52" height="88" fill="#4C9A57" />
          <rect x="10" y="6" width="52" height="88" {...lines} />
          <path d="M16 6v88M56 6v88M16 28h40M16 72h40M36 28v44" {...lines} />
          <path d="M10 50h52" stroke="#fff" strokeWidth="1.2" />
        </svg>
      );
    case 'gridiron':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#2E8B3E" />
          <rect y="0" width="72" height="10" fill="#1F6E2F" />
          <rect y="90" width="72" height="10" fill="#1F6E2F" />
          {Array.from({ length: 9 }).map((_, i) => (
            <path key={i} d={`M3 ${10 + (i + 1) * 8}h66`} {...lines} />
          ))}
          <rect x="3" y="3" width="66" height="94" {...lines} />
        </svg>
      );
    case 'diamond':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#2E9B4A" />
          {Array.from({ length: 10 }).map((_, i) => (
            <rect key={i} y={i * 10} width="72" height="10" fill={i % 2 ? '#2A9145' : '#34A853'} />
          ))}
          <path d="M36 88 L10 62 A40 40 0 0 1 62 62 Z" fill="#C9894F" opacity="0.9" />
          <path d="M36 82 L24 70 L36 58 L48 70 Z" fill="#3BAF5A" />
          <path d="M36 88 L2 54M36 88 L70 54" {...lines} />
          <circle cx="36" cy="70" r="2.2" fill="#C9894F" stroke="#fff" strokeWidth="0.4" />
          {[[36, 82], [48, 70], [36, 58], [24, 70]].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x - 1.2} y={y - 1.2} width="2.4" height="2.4" fill="#fff" />
          ))}
        </svg>
      );
    case 'oval':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#2A8F45" />
          <ellipse cx="36" cy="50" rx="34" ry="48" fill="#35A853" />
          <ellipse cx="36" cy="50" rx="34" ry="48" {...lines} />
          <ellipse cx="36" cy="50" rx="18" ry="26" {...lines} strokeDasharray="2 2" />
          <rect x="33" y="38" width="6" height="24" fill="#D9C38A" />
          <path d="M33 41h6M33 59h6" stroke="#fff" strokeWidth="0.5" />
        </svg>
      );
    case 'rink':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#BFD9EA" />
          <rect x="3" y="3" width="66" height="94" rx="16" fill="#EEF6FB" stroke="#9BB8CC" strokeWidth="0.8" />
          <path d="M3 50h66" stroke="#E0413B" strokeWidth="1.2" />
          <path d="M3 34h66M3 66h66" stroke="#2F6FD6" strokeWidth="1.2" />
          <path d="M8 12h56M8 88h56" stroke="#E0413B" strokeWidth="0.5" />
          <circle cx="36" cy="50" r="7" fill="none" stroke="#2F6FD6" strokeWidth="0.6" />
          {[[20, 22], [52, 22], [20, 78], [52, 78]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="none" stroke="#E0413B" strokeWidth="0.5" />
          ))}
        </svg>
      );
    case 'table':
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#1E2A44" />
          <rect x="10" y="8" width="52" height="84" fill="#1F6FB2" />
          <rect x="10" y="8" width="52" height="84" fill="none" stroke="#fff" strokeWidth="1.2" />
          <path d="M36 8v84" stroke="#fff" strokeWidth="0.4" />
          <path d="M6 50h60" stroke="#0E1424" strokeWidth="2" />
          <path d="M6 50h60" stroke="#fff" strokeWidth="0.4" />
        </svg>
      );
    default:
      return (
        <svg className="bg" viewBox="0 0 72 100" preserveAspectRatio="none">
          <rect width="72" height="100" fill="#2FA84F" />
          {Array.from({ length: 10 }).map((_, i) => (
            <rect key={i} y={i * 10} width="72" height="10" fill={i % 2 ? '#2B9E4A' : '#33B055'} />
          ))}
          <rect x="3" y="3" width="66" height="94" {...lines} />
          <path d="M3 50h66" {...lines} />
          <circle cx="36" cy="50" r="8" {...lines} />
          {sport.id === 'soccer' ? (
            <>
              <rect x="18" y="3" width="36" height="14" {...lines} />
              <rect x="18" y="83" width="36" height="14" {...lines} />
            </>
          ) : (
            <>
              <path d="M3 25h66M3 75h66" {...lines} strokeDasharray="2 2" />
            </>
          )}
        </svg>
      );
  }
}
