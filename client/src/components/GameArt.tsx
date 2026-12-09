import type { GameMeta } from '@shared/catalog';

/** Original vector key-art for each game (no external assets). */
export function GameArt({ game, className = '' }: { game: GameMeta; className?: string }) {
  const a = game.accent;
  const common = { viewBox: '0 0 320 180', className: `w-full h-full ${className}`, role: 'img', 'aria-label': `${game.title} artwork` } as const;
  const bg = (
    <>
      <defs>
        <linearGradient id={`g-${game.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141D33" />
          <stop offset="1" stopColor="#0B1020" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#g-${game.id})`} />
    </>
  );
  switch (game.id) {
    case 'pixel-run':
      return (
        <svg {...common}>
          {bg}
          <ellipse cx="80" cy="170" rx="140" ry="70" fill="#1C2742" />
          <ellipse cx="260" cy="175" rx="120" ry="60" fill="#1C2742" />
          <rect x="0" y="140" width="120" height="40" fill="#2A3557" /><rect x="0" y="140" width="120" height="6" fill="#B8F36B" />
          <rect x="160" y="140" width="160" height="40" fill="#2A3557" /><rect x="160" y="140" width="160" height="6" fill="#B8F36B" />
          <rect x="120" y="96" width="70" height="10" rx="4" fill="#6384A5" />
          {[0, 1, 2, 3].map((i) => <circle key={i} cx={140 + i * 22} cy={70 - Math.sin((i / 3) * Math.PI) * 14} r="6" fill="#F3C96B" />)}
          <g transform="translate(60 108)"><rect width="30" height="30" rx="8" fill="#B8F36B" /><rect x="16" y="9" width="4" height="7" fill="#0B1020" /><rect x="23" y="9" width="4" height="7" fill="#0B1020" /></g>
          <g transform="translate(140 60) rotate(-12)"><rect width="26" height="26" rx="7" fill="#6BC9F3" /><rect x="14" y="8" width="4" height="6" fill="#0B1020" /><rect x="20" y="8" width="4" height="6" fill="#0B1020" /></g>
          <g transform="translate(220 112)"><rect width="26" height="26" rx="7" fill="#F3C96B" /><rect x="14" y="8" width="4" height="6" fill="#0B1020" /><rect x="20" y="8" width="4" height="6" fill="#0B1020" /></g>
          <g transform="translate(276 60)"><rect width="4" height="80" fill="#D8DDE8" /><path d="M4 4 L34 14 L4 26Z" fill="#B8F36B" /></g>
        </svg>
      );
    case 'battle-blocks':
      return (
        <svg {...common}>
          {bg}
          <ellipse cx="160" cy="100" rx="130" ry="62" fill="#1C2742" stroke={a} strokeWidth="3" strokeOpacity=".7" />
          <circle cx="110" cy="100" r="12" fill="#6384A5" /><circle cx="210" cy="100" r="12" fill="#6384A5" />
          <rect x="128" y="70" width="30" height="30" rx="4" fill="#B8F36B" transform="rotate(15 143 85)" />
          <rect x="168" y="86" width="30" height="30" rx="4" fill="#F36BC9" transform="rotate(-20 183 101)" />
          <circle cx="162" cy="92" r="6" fill="#EEF2FF" />
          <path d="M160 80 l6 -14 M170 84 l14 -8 M168 96 l16 4" stroke="#EEF2FF" strokeWidth="3" strokeLinecap="round" />
          <rect x="70" y="118" width="24" height="24" rx="4" fill="#6BC9F3" />
        </svg>
      );
    case 'mini-racers':
      return (
        <svg {...common}>
          {bg}
          <path d="M40 140 C40 40 280 40 280 90 S140 160 40 140Z" fill="none" stroke="#2A3557" strokeWidth="34" />
          <path d="M40 140 C40 40 280 40 280 90 S140 160 40 140Z" fill="none" stroke="#EEF2FF" strokeWidth="2" strokeDasharray="10 10" />
          <g transform="translate(150 50) rotate(8)"><rect width="34" height="18" rx="5" fill={a} /><rect x="22" y="3" width="8" height="12" rx="2" fill="#0B1020" /></g>
          <g transform="translate(110 58) rotate(-4)"><rect width="34" height="18" rx="5" fill="#6BC9F3" /><rect x="22" y="3" width="8" height="12" rx="2" fill="#0B1020" /></g>
          <line x1="160" y1="0" x2="160" y2="180" stroke="#0B1020" strokeWidth="4" />
        </svg>
      );
    case 'space-survival':
      return (
        <svg {...common}>
          {bg}
          {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={(i * 53) % 320} cy={(i * 37) % 180} r={i % 3 ? 1 : 1.8} fill="#9BA8C3" />)}
          <path d="M150 110 l12 -30 l12 30 l-12 -6Z" fill={a} />
          <path d="M120 120 l8 -20 l8 20 l-8 -4Z" fill="#B8F36B" />
          <line x1="162" y1="76" x2="162" y2="30" stroke={a} strokeWidth="3" strokeDasharray="6 6" />
          {[[60, 40], [250, 50], [270, 120], [40, 130]].map(([x, y], i) => <path key={i} d={`M${x} ${y} l14 8 l-14 8 l-14 -8Z`} fill="#F37B6B" />)}
        </svg>
      );
    case 'arena-fighters':
      return (
        <svg {...common}>
          {bg}
          <rect x="0" y="140" width="320" height="40" fill="#1C2742" />
          <g transform="translate(90 64)"><rect width="40" height="56" rx="10" fill={a} /><rect x="38" y="16" width="24" height="12" rx="6" fill={a} /><rect x="8" y="56" width="10" height="20" fill={a} /><rect x="24" y="56" width="10" height="20" fill={a} /></g>
          <g transform="translate(190 64)"><rect width="40" height="56" rx="10" fill="#F37B6B" /><rect x="-16" y="10" width="20" height="24" rx="5" fill="#6384A5" /><rect x="6" y="56" width="10" height="20" fill="#F37B6B" /><rect x="22" y="56" width="10" height="20" fill="#F37B6B" /></g>
          <rect x="20" y="20" width="110" height="10" rx="5" fill="#26324F" /><rect x="20" y="20" width="80" height="10" rx="5" fill={a} />
          <rect x="190" y="20" width="110" height="10" rx="5" fill="#26324F" /><rect x="220" y="20" width="80" height="10" rx="5" fill="#F37B6B" />
        </svg>
      );
    case 'head-ball':
      return (
        <svg {...common}>
          {bg}
          <rect x="0" y="120" width="320" height="60" fill="#2A6E3F" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={i * 80} y="120" width="40" height="60" fill="#2F7A46" />)}
          <line x1="160" y1="120" x2="160" y2="180" stroke="#fff" strokeOpacity=".5" strokeWidth="3" />
          <rect x="0" y="62" width="34" height="58" fill="none" stroke="#EEF2FF" strokeWidth="4" />
          <rect x="286" y="62" width="34" height="58" fill="none" stroke="#EEF2FF" strokeWidth="4" />
          <g transform="translate(92 74)"><circle r="26" fill="#B8F36B" /><rect x="-26" y="-20" width="52" height="9" fill="#6BC9F3" /><circle cx="10" cy="-2" r="7" fill="#fff" /><circle cx="12" cy="-2" r="3.5" fill="#0B1020" /></g>
          <g transform="translate(226 74) scale(-1 1)"><circle r="26" fill="#F36BC9" /><rect x="-26" y="-20" width="52" height="9" fill="#F37B6B" /><circle cx="10" cy="-2" r="7" fill="#fff" /><circle cx="12" cy="-2" r="3.5" fill="#0B1020" /></g>
          <circle cx="160" cy="48" r="13" fill="#EEF2FF" /><circle cx="160" cy="48" r="4" fill="#0B1020" />
          <path d="M130 64 q15 -20 30 -16" stroke="#EEF2FF" strokeWidth="2" strokeDasharray="4 4" fill="none" />
        </svg>
      );
    case 'frost-feast':
      return (
        <svg {...common}>
          <rect width="320" height="180" fill="#CFE4F5" />
          {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40} y="0" width="40" height="22" fill="#26324F" />)}
          {[[40, 60], [80, 60], [120, 60], [200, 100], [240, 100]].map(([x, y]) => <rect key={x + '-' + y} x={x} y={y} width="36" height="36" rx="6" fill="#6BC9F3" fillOpacity=".6" stroke="#BFEAFF" strokeWidth="3" />)}
          <g transform="translate(150 118)"><path d="M-12 6 L12 6 L0 34Z" fill="#D9A35B" /><circle r="16" fill="#F36BC9" /><circle cx="-5" cy="0" r="2.5" fill="#0B1020" /><circle cx="5" cy="0" r="2.5" fill="#0B1020" /></g>
          <g transform="translate(262 58)"><rect x="-18" y="-18" width="36" height="38" rx="12" fill="#F28C28" /><circle cx="-7" cy="-2" r="5" fill="#fff" /><circle cx="7" cy="-2" r="5" fill="#fff" /></g>
          {[[60, 140], [100, 140], [210, 50], [180, 160]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" fill="#9B5DE5" />)}
          <path d="M268 140 a18 18 0 0 1 30 0" stroke="#F3C93B" strokeWidth="8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'ember-tide':
      return (
        <svg {...common}>
          {bg}
          <rect x="0" y="140" width="320" height="40" fill="#2A3557" />
          <rect x="70" y="140" width="60" height="12" fill="#E2452C" /><rect x="70" y="140" width="60" height="4" fill="#F3C93B" />
          <rect x="190" y="140" width="60" height="12" fill="#2F7FD6" /><rect x="190" y="140" width="60" height="4" fill="#6BC9F3" />
          <rect x="0" y="60" width="140" height="14" fill="#2A3557" /><rect x="0" y="60" width="140" height="4" fill="#5BB36F" />
          <path d="M30 60 v-36 a14 14 0 0 1 28 0 v36Z" fill="#141D33" stroke="#F28C28" strokeWidth="3" />
          <path d="M76 60 v-36 a14 14 0 0 1 28 0 v36Z" fill="#141D33" stroke="#4D9DE0" strokeWidth="3" />
          <g transform="translate(96 112)"><rect x="-12" y="0" width="24" height="22" rx="7" fill="#F28C28" /><path d="M-12 4 L-6 -16 L0 2 L6 -18 L12 4Z" fill="#F3C93B" /><circle cx="4" cy="9" r="3" fill="#fff" /></g>
          <g transform="translate(222 112)"><rect x="-12" y="0" width="24" height="22" rx="7" fill="#4D9DE0" /><path d="M0 -20 L-11 2 L11 2Z" fill="#6BC9F3" /><circle cx="4" cy="9" r="3" fill="#fff" /></g>
          <path d="M160 96 l8 10 l-8 10 l-8 -10Z" fill="#F28C28" /><path d="M280 96 l8 10 l-8 10 l-8 -10Z" fill="#4D9DE0" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          {bg}
          {['#B8F36B', '#6BC9F3', '#F3C96B', '#F36BC9'].map((c, i) => <rect key={c} x={58 + i * 54} y={52} width="44" height="44" rx="12" fill={c} opacity={i === 2 ? 1 : 0.55} />)}
          <rect x="160" y="54" width="0" height="0" />
          <text x="160" y="140" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="22" fill="#F3C96B">YELLOW!</text>
          <rect x="164" y="46" width="56" height="56" rx="14" fill="none" stroke="#EEF2FF" strokeWidth="3" />
        </svg>
      );
  }
}
