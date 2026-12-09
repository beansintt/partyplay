// The PartyPlay "Tropa": an original cast of Pinoy meme archetypes.
// Every character is an original drawing — no real person's likeness or name.

export interface TropaMember {
  id: string;
  name: string;
  role: string;
  line: string; // catchphrase shown in speech bubbles
  color: string;
}

export const TROPA: TropaMember[] = [
  { id: 'kuya-stream', name: 'Kuya Stream', role: 'Ang streamer na laging live', line: 'Live na tayo, mga lodi!', color: '#9B5DE5' },
  { id: 'tita-tsinelas', name: 'Tita Tsinelas', role: 'Hindi ka makakatakas', line: 'SINO NAMBATO?!', color: '#EF3E4A' },
  { id: 'totoo-tito', name: 'Totoo Tito', role: 'Kumpiyansa level 100', line: 'Lakad mo, totoo!', color: '#FFD23F' },
  { id: 'petmalu', name: 'Lodi Petmalu', role: 'Hari ng kanto', line: 'Petmalu, lodi!', color: '#3BB273' },
  { id: 'tanod-tonyo', name: 'Tanod Tonyo', role: 'Bantay ng barangay', line: 'Bawal tambay dito!', color: '#F28C28' },
  { id: 'barker-boy', name: 'Barker Boy', role: 'Boses ng terminal', line: 'Cubao! Cubao! Isa na lang!', color: '#3A86FF' },
];

const OUT = '#0d0616';

/** Shared chibi body. Accessories are layered per character. */
function Body({ skin, shirt, pants = '#2E3A59' }: { skin: string; shirt: string; pants?: string }) {
  return (
    <g stroke={OUT} strokeWidth="4" strokeLinejoin="round">
      <rect x="72" y="200" width="22" height="30" rx="6" fill={pants} />
      <rect x="106" y="200" width="22" height="30" rx="6" fill={pants} />
      <rect x="64" y="226" width="34" height="12" rx="6" fill="#fff" />
      <rect x="102" y="226" width="34" height="12" rx="6" fill="#fff" />
      <path d="M60 150 q40 -22 80 0 l6 56 h-92 z" fill={shirt} />
      <rect x="40" y="152" width="22" height="46" rx="11" fill={skin} />
      <rect x="138" y="152" width="22" height="46" rx="11" fill={skin} />
      <circle cx="100" cy="92" r="58" fill={skin} />
    </g>
  );
}
function Face({ mood = 'happy' }: { mood?: 'happy' | 'shout' | 'cool' | 'angry' }) {
  return (
    <g stroke={OUT} strokeWidth="4" strokeLinecap="round">
      {mood === 'cool' ? (
        <g>
          <rect x="56" y="80" width="40" height="22" rx="8" fill={OUT} />
          <rect x="104" y="80" width="40" height="22" rx="8" fill={OUT} />
          <line x1="96" y1="88" x2="104" y2="88" />
          <path d="M66 84 l10 0" stroke="#fff" strokeWidth="3" />
        </g>
      ) : mood === 'angry' ? (
        <g>
          <path d="M62 74 l26 10 M138 74 l-26 10" />
          <circle cx="78" cy="94" r="7" fill={OUT} />
          <circle cx="122" cy="94" r="7" fill={OUT} />
        </g>
      ) : (
        <g>
          <circle cx="78" cy="92" r="8" fill={OUT} />
          <circle cx="122" cy="92" r="8" fill={OUT} />
          <circle cx="80" cy="89" r="2.5" fill="#fff" stroke="none" />
          <circle cx="124" cy="89" r="2.5" fill="#fff" stroke="none" />
        </g>
      )}
      {mood === 'shout' || mood === 'angry' ? (
        <path d="M84 116 q16 -8 32 0 q-4 22 -16 22 q-12 0 -16 -22z" fill="#7A1F2B" />
      ) : (
        <path d="M80 118 q20 18 40 0" fill="none" />
      )}
      <circle cx="62" cy="112" r="8" fill="#F28C9B" stroke="none" opacity=".5" />
      <circle cx="138" cy="112" r="8" fill="#F28C9B" stroke="none" opacity=".5" />
    </g>
  );
}

export function TropaArt({ id, className = '' }: { id: string; className?: string }) {
  const svg = (children: React.ReactNode) => (
    <svg viewBox="0 0 200 250" className={className} role="img" aria-label={TROPA.find((t) => t.id === id)?.name}>
      <ellipse cx="100" cy="240" rx="62" ry="8" fill="#000" opacity=".25" />
      {children}
    </svg>
  );
  switch (id) {
    case 'kuya-stream':
      return svg(
        <>
          <Body skin="#C68642" shirt="#9B5DE5" />
          {/* hoodie hood + hair */}
          <path d="M44 92 q0 -66 56 -66 q56 0 56 66 q-10 -34 -56 -36 q-46 2 -56 36z" fill="#1E1230" stroke={OUT} strokeWidth="4" />
          <Face mood="happy" />
          {/* gaming headset with mic */}
          <g stroke={OUT} strokeWidth="4" fill="#3A86FF">
            <path d="M40 92 q0 -74 60 -74 q60 0 60 74" fill="none" strokeWidth="9" stroke={OUT} />
            <path d="M40 92 q0 -74 60 -74 q60 0 60 74" fill="none" strokeWidth="5" stroke="#3A86FF" />
            <rect x="30" y="80" width="22" height="36" rx="9" />
            <rect x="148" y="80" width="22" height="36" rx="9" />
            <path d="M48 112 q10 26 34 24" fill="none" strokeWidth="4" />
            <circle cx="84" cy="136" r="6" fill={OUT} />
          </g>
          {/* LIVE badge */}
          <g transform="translate(128 164) rotate(-8)">
            <rect x="0" y="0" width="52" height="22" rx="6" fill="#EF3E4A" stroke={OUT} strokeWidth="3" />
            <text x="26" y="16" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="16" fill="#fff">LIVE</text>
          </g>
        </>,
      );
    case 'tita-tsinelas':
      return svg(
        <>
          <Body skin="#D9A066" shirt="#EF3E4A" pants="#EF3E4A" />
          {/* floral duster pattern */}
          {[[78, 176], [112, 186], [96, 196], [124, 166]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#FFD23F" stroke={OUT} strokeWidth="2" />)}
          {/* hair with curlers */}
          <path d="M42 96 q-4 -70 58 -70 q62 0 58 70 q-14 -40 -58 -40 q-44 0 -58 40z" fill="#3B2314" stroke={OUT} strokeWidth="4" />
          {[60, 88, 116, 142].map((x) => <rect key={x} x={x - 10} y="22" width="20" height="16" rx="6" fill="#F36BC9" stroke={OUT} strokeWidth="3" />)}
          <Face mood="angry" />
          {/* raised tsinelas */}
          <g transform="translate(150 118) rotate(-35)">
            <rect x="0" y="-6" width="26" height="60" rx="12" fill="#3A86FF" stroke={OUT} strokeWidth="4" />
            <path d="M4 12 q9 10 18 0" fill="none" stroke="#fff" strokeWidth="4" />
          </g>
          <path d="M170 92 l14 -8 M174 104 l18 0 M170 116 l14 8" stroke="#FFD23F" strokeWidth="4" strokeLinecap="round" />
        </>,
      );
    case 'totoo-tito':
      return svg(
        <>
          <Body skin="#A86B3C" shirt="#FFD23F" pants="#1E1230" />
          {/* slick hair */}
          <path d="M44 86 q0 -60 58 -60 q52 0 56 52 q-30 -26 -72 -14 q-26 8 -42 22z" fill="#1E1230" stroke={OUT} strokeWidth="4" />
          <path d="M70 34 q30 -8 60 6" stroke="#fff" strokeWidth="3" opacity=".5" fill="none" />
          <Face mood="cool" />
          {/* polo collar */}
          <path d="M80 150 l20 18 l20 -18" fill="#fff" stroke={OUT} strokeWidth="4" />
          {/* motion lines: confident walk */}
          <path d="M14 190 h24 M8 204 h30 M16 218 h20" stroke="#FFD23F" strokeWidth="5" strokeLinecap="round" />
        </>,
      );
    case 'petmalu':
      return svg(
        <>
          <Body skin="#8D5524" shirt="#fff" pants="#3BB273" />
          {/* sando straps */}
          <path d="M76 152 v20 M124 152 v20" stroke="#3BB273" strokeWidth="8" />
          {/* bucket hat */}
          <path d="M40 66 q60 -30 120 0 l-14 -36 q-46 -22 -92 0z" fill="#3BB273" stroke={OUT} strokeWidth="4" />
          <path d="M30 70 q70 -18 140 0" fill="none" stroke={OUT} strokeWidth="6" />
          <Face mood="happy" />
          {/* thumbs up */}
          <g transform="translate(150 128)">
            <rect x="0" y="12" width="26" height="24" rx="6" fill="#8D5524" stroke={OUT} strokeWidth="4" />
            <rect x="6" y="-6" width="11" height="22" rx="5" fill="#8D5524" stroke={OUT} strokeWidth="4" />
          </g>
          {/* gold chain */}
          <path d="M80 154 q20 22 40 0" fill="none" stroke="#FFD23F" strokeWidth="5" strokeDasharray="3 4" />
        </>,
      );
    case 'tanod-tonyo':
      return svg(
        <>
          <Body skin="#C68642" shirt="#F28C28" pants="#2E3A59" />
          {/* reflective vest stripes */}
          <path d="M66 176 h68 M64 192 h72" stroke="#FFF6E5" strokeWidth="5" />
          {/* cap */}
          <path d="M46 70 q54 -56 108 0z" fill="#2E3A59" stroke={OUT} strokeWidth="4" />
          <path d="M100 66 q50 -4 74 10 l-74 4z" fill="#2E3A59" stroke={OUT} strokeWidth="4" />
          <text x="100" y="58" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="15" fill="#FFD23F">TANOD</text>
          <Face mood="shout" />
          {/* flashlight beam */}
          <g transform="translate(150 150)">
            <rect x="0" y="0" width="16" height="34" rx="5" fill="#FFD23F" stroke={OUT} strokeWidth="4" />
            <path d="M8 0 l-26 -60 l52 0z" fill="#FFD23F" opacity=".25" />
          </g>
        </>,
      );
    case 'barker-boy':
    default:
      return svg(
        <>
          <Body skin="#A86B3C" shirt="#3A86FF" pants="#2E3A59" />
          {/* towel over shoulder */}
          <path d="M56 150 q20 -10 30 6 l-6 40 q-16 4 -26 -6z" fill="#FFF6E5" stroke={OUT} strokeWidth="4" />
          <path d="M60 170 h20 M58 182 h20" stroke="#EF3E4A" strokeWidth="3" />
          {/* spiky hair */}
          <path d="M44 82 l8 -40 l16 20 l12 -32 l16 26 l14 -30 l12 30 l18 -22 l6 44 q-56 -30 -102 4z" fill="#1E1230" stroke={OUT} strokeWidth="4" strokeLinejoin="round" />
          <Face mood="shout" />
          {/* destination sign */}
          <g transform="translate(130 150) rotate(10)">
            <rect x="0" y="0" width="62" height="32" rx="4" fill="#FFD23F" stroke={OUT} strokeWidth="4" />
            <text x="31" y="23" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="18" fill={OUT}>CUBAO</text>
          </g>
        </>,
      );
  }
}

/** Komiks speech bubble. */
export function Bubble({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`relative inline-block rounded-2xl border-[3px] border-[#0d0616] bg-white px-3 py-1.5 font-display text-lg text-[#0d0616] shadow-[3px_3px_0_#0d0616] ${className}`}>
      {text}
      <span className="absolute -bottom-[10px] left-6 h-4 w-4 rotate-45 border-b-[3px] border-r-[3px] border-[#0d0616] bg-white" />
    </div>
  );
}
