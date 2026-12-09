// Original illustrations of iconic Philippine places, used as page and game backdrops.
const OUT = '#0d0616';

export const PLACES = [
  { id: 'court', name: 'Barangay Court', where: 'Kahit saang barangay', blurb: 'Liga tuwing gabi, banderitas, at sigawan ng tropa.' },
  { id: 'edsa', name: 'EDSA', where: 'Metro Manila', blurb: 'Jeep, bus, MRT — at trapik na walang katapusan.' },
  { id: 'sari-sari', name: 'Sari-Sari Store', where: 'Sa kanto', blurb: 'Tingi-tingi, chismis, at utang na "bukas na lang."' },
  { id: 'manila-bay', name: 'Manila Bay', where: 'Roxas Boulevard', blurb: 'Pinaka-sikat na sunset sa bansa.' },
  { id: 'chocolate-hills', name: 'Chocolate Hills', where: 'Bohol', blurb: 'Higit 1,200 na burol na parang tsokolate.' },
] as const;

export function Banderitas({ className = '', count = 28 }: { className?: string; count?: number }) {
  const colors = ['#EF3E4A', '#FFD23F', '#3A86FF', '#3BB273', '#FFF6E5', '#F36BC9'];
  const w = 1000 / count;
  return (
    <svg viewBox="0 0 1000 46" preserveAspectRatio="none" className={`w-full h-8 ${className}`} aria-hidden>
      <path d={`M0 6 Q500 22 1000 6`} stroke="#0d0616" strokeWidth="3" fill="none" />
      {Array.from({ length: count }, (_, i) => {
        const x = i * w + 2;
        const sag = Math.sin((i / count) * Math.PI) * 8;
        return <path key={i} d={`M${x} ${6 + sag} L${x + w - 4} ${6 + sag} L${x + w / 2 - 2} ${40 + sag} Z`} fill={colors[i % colors.length]} stroke="#0d0616" strokeWidth="2.5" />;
      })}
    </svg>
  );
}

function Jeepney({ x, y, s = 1, body = '#EF3E4A', sign = 'CUBAO' }: { x: number; y: number; s?: number; body?: string; sign?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={OUT} strokeWidth="3" strokeLinejoin="round">
      <path d="M0 40 v-26 q0 -8 8 -8 h130 l22 14 v20z" fill={body} />
      <rect x="6" y="-8" width="128" height="16" rx="4" fill="#FFD23F" />
      <text x="70" y="5" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="13" fill={OUT} stroke="none">{sign}</text>
      {[14, 40, 66, 92].map((wx) => <rect key={wx} x={wx} y="12" width="20" height="12" rx="2" fill="#BDE3FF" />)}
      <path d="M138 8 l18 12 h-18z" fill="#BDE3FF" />
      <path d="M0 30 h160" stroke="#fff" strokeWidth="3" />
      <path d="M4 24 h120" stroke="#3A86FF" strokeWidth="2" strokeDasharray="6 4" />
      <circle cx="34" cy="42" r="10" fill="#222" /><circle cx="34" cy="42" r="4" fill="#ccc" />
      <circle cx="130" cy="42" r="10" fill="#222" /><circle cx="130" cy="42" r="4" fill="#ccc" />
      <path d="M150 -4 l8 -14 l6 14" fill="#C0C0C0" />{/* hood horse ornament */}
    </g>
  );
}

export function PinoyScene({ id, className = '' }: { id: string; className?: string }) {
  const svg = (children: React.ReactNode, sky: [string, string]) => (
    <svg viewBox="0 0 640 360" className={`w-full h-full ${className}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={PLACES.find((p) => p.id === id)?.name}>
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient>
      </defs>
      <rect width="640" height="360" fill={`url(#sky-${id})`} />
      {children}
    </svg>
  );
  switch (id) {
    case 'edsa':
      return svg(
        <>
          <circle cx="520" cy="80" r="36" fill="#FFB347" opacity=".9" />
          {[[20, 150, 60, 210], [90, 120, 50, 240], [150, 160, 70, 200], [470, 130, 60, 230], [540, 100, 80, 260]].map(([x, y, w, h]) => (
            <g key={x}><rect x={x} y={y} width={w} height={h} fill="#3A2459" stroke={OUT} strokeWidth="3" />
              {Array.from({ length: 6 }, (_, k) => <rect key={k} x={x + 8 + (k % 2) * (w / 2 - 4)} y={y + 14 + Math.floor(k / 2) * 26} width="12" height="14" fill="#FFD23F" opacity=".7" />)}</g>
          ))}
          {/* MRT viaduct + train */}
          <rect x="0" y="170" width="640" height="16" fill="#8A7BB0" stroke={OUT} strokeWidth="3" />
          {[60, 220, 380, 540].map((x) => <rect key={x} x={x} y="186" width="20" height="80" fill="#8A7BB0" stroke={OUT} strokeWidth="3" />)}
          <g stroke={OUT} strokeWidth="3"><rect x="250" y="140" width="220" height="30" rx="8" fill="#EEF2FF" />{[264, 304, 344, 384, 424].map((x) => <rect key={x} x={x} y="148" width="26" height="12" fill="#3A86FF" />)}<path d="M250 160 h220" stroke="#3BB273" strokeWidth="4" /></g>
          <rect x="0" y="266" width="640" height="94" fill="#3D3A4B" />
          <path d="M0 312 h640" stroke="#FFD23F" strokeWidth="4" strokeDasharray="30 22" />
          <Jeepney x={30} y={228} body="#EF3E4A" sign="CUBAO" />
          <Jeepney x={230} y={236} body="#3A86FF" sign="QUIAPO" s={0.95} />
          <Jeepney x={430} y={230} body="#3BB273" sign="MONUMENTO" />
          <Jeepney x={130} y={290} body="#F28C28" sign="BACLARAN" s={1.1} />
          <Jeepney x={360} y={292} body="#9B5DE5" sign="ALABANG" s={1.1} />
        </>,
        ['#FF8A5C', '#3A2459'],
      );
    case 'sari-sari':
      return svg(
        <>
          <rect x="0" y="290" width="640" height="70" fill="#7A6A5A" />
          <g stroke={OUT} strokeWidth="4" strokeLinejoin="round">
            <rect x="110" y="70" width="420" height="230" fill="#F2D3A0" />
            <path d="M90 80 l230 -60 l230 60z" fill="#3A86FF" />
            <rect x="150" y="110" width="340" height="120" fill="#2A1A3E" />
            {Array.from({ length: 11 }, (_, i) => <line key={i} x1={160 + i * 32} y1="110" x2={160 + i * 32} y2="230" stroke="#C8A05A" strokeWidth="5" />)}
            <rect x="140" y="230" width="360" height="22" fill="#A86B3C" />
            <rect x="200" y="74" width="240" height="30" rx="4" fill="#FFD23F" />
          </g>
          <text x="320" y="96" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="22" fill={OUT}>ALING NENA STORE</text>
          {/* hanging snack sachets */}
          {Array.from({ length: 9 }, (_, i) => (
            <g key={i}>
              <line x1={176 + i * 36} y1="112" x2={176 + i * 36} y2={130 + (i % 3) * 10} stroke="#ddd" strokeWidth="2" />
              {Array.from({ length: 3 }, (_, k) => <rect key={k} x={166 + i * 36} y={130 + (i % 3) * 10 + k * 22} width="20" height="18" rx="2" fill={['#EF3E4A', '#FFD23F', '#3BB273', '#F28C28', '#F36BC9'][(i + k) % 5]} stroke={OUT} strokeWidth="2" />)}
            </g>
          ))}
          {/* bench + soft drinks crate */}
          <g stroke={OUT} strokeWidth="4"><rect x="40" y="262" width="80" height="12" fill="#A86B3C" /><rect x="48" y="274" width="8" height="24" fill="#A86B3C" /><rect x="104" y="274" width="8" height="24" fill="#A86B3C" /><rect x="520" y="252" width="70" height="44" fill="#EF3E4A" />{[530, 548, 566].map((x) => <rect key={x} x={x} y="240" width="10" height="16" rx="3" fill="#5A2C1A" />)}</g>
        </>,
        ['#7CC8FF', '#CFEFFF'],
      );
    case 'manila-bay':
      return svg(
        <>
          <circle cx="320" cy="190" r="62" fill="#FFD23F" />
          <circle cx="320" cy="190" r="90" fill="#FFD23F" opacity=".18" />
          <rect x="0" y="200" width="640" height="160" fill="#3A2C6B" />
          {Array.from({ length: 9 }, (_, i) => <rect key={i} x={260 + (i % 3) * 14 - i * 2} y={210 + i * 12} width={120 - i * 8} height="4" rx="2" fill="#FFD23F" opacity={0.7 - i * 0.06} />)}
          <path d="M520 200 h120" stroke="#5B4E8A" strokeWidth="4" />
          <g transform="translate(560 186)" fill="#2A1A3E"><rect x="0" y="0" width="40" height="10" /><rect x="6" y="-10" width="10" height="10" /></g>
          {/* sea wall + palm trees */}
          <rect x="0" y="300" width="640" height="60" fill="#5B4E8A" stroke={OUT} strokeWidth="3" />
          {[60, 170, 470, 590].map((x, i) => (
            <g key={x} stroke={OUT} strokeWidth="3" fill="#2A1A3E">
              <path d={`M${x} 300 q${i % 2 ? 10 : -10} -80 ${i % 2 ? 4 : -4} -150`} fill="none" strokeWidth="9" stroke="#2A1A3E" />
              {[-60, -20, 20, 60, 100].map((a) => <path key={a} d={`M${x + (i % 2 ? 4 : -4)} 150 q${Math.cos((a * Math.PI) / 180) * 40} ${Math.sin((a * Math.PI) / 180) * 10 - 20} ${Math.cos((a * Math.PI) / 180) * 70} ${Math.sin((a * Math.PI) / 180) * 30 + 10}`} strokeWidth="7" stroke="#2A1A3E" fill="none" strokeLinecap="round" />)}
            </g>
          ))}
          {/* people silhouettes on the baywalk */}
          {[250, 280, 400].map((x) => <g key={x} fill="#1E1230"><circle cx={x} cy="270" r="8" /><rect x={x - 7} y="278" width="14" height="24" rx="5" /></g>)}
        </>,
        ['#FF6B6B', '#FFB347'],
      );
    case 'chocolate-hills':
      return svg(
        <>
          <circle cx="110" cy="80" r="30" fill="#FFF6E5" />
          {[[60, 260, 120], [180, 250, 150], [320, 262, 130], [450, 248, 160], [590, 260, 140], [120, 300, 140], [260, 305, 160], [400, 300, 150], [540, 305, 170]].map(([x, y, w], i) => (
            <g key={i}>
              <ellipse cx={x} cy={y} rx={w / 2} ry={w / 2.4} fill={i < 5 ? '#8B5A2B' : '#A0683A'} stroke={OUT} strokeWidth="3" />
              <ellipse cx={x - w / 6} cy={y - w / 5} rx={w / 8} ry={w / 14} fill="#C68642" opacity=".6" />
            </g>
          ))}
          <rect x="0" y="320" width="640" height="40" fill="#3BB273" stroke={OUT} strokeWidth="3" />
        </>,
        ['#8FD3FF', '#E6F7FF'],
      );
    case 'court':
    default:
      return svg(
        <>
          {Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(i * 97) % 640} cy={(i * 53) % 150} r={i % 4 ? 1.2 : 2} fill="#FFF6E5" opacity=".7" />)}
          {/* houses behind the court */}
          {[[0, 150, 120], [110, 170, 110], [210, 140, 130], [420, 160, 120], [530, 145, 110]].map(([x, y, w], i) => (
            <g key={x} stroke={OUT} strokeWidth="3">
              <rect x={x} y={y} width={w} height={220 - y + 60} fill={['#5B3E8A', '#4A3470', '#6B4A9A'][i % 3]} />
              <path d={`M${x - 6} ${y} l${w / 2 + 6} -34 l${w / 2 + 6} 34z`} fill="#8A7BB0" />
              <rect x={x + w / 2 - 14} y={y + 26} width="28" height="22" fill="#FFD23F" opacity=".8" />
            </g>
          ))}
          {/* banderitas strings */}
          {[0, 1].map((r) => (
            <g key={r}>
              <path d={`M0 ${70 + r * 34} Q320 ${110 + r * 34} 640 ${70 + r * 34}`} stroke={OUT} strokeWidth="2" fill="none" />
              {Array.from({ length: 22 }, (_, i) => { const x = i * 30 + 5; const yy = 70 + r * 34 + Math.sin((x / 640) * Math.PI) * 36; return <path key={i} d={`M${x} ${yy} l22 0 l-11 18z`} fill={['#EF3E4A', '#FFD23F', '#3A86FF', '#3BB273', '#FFF6E5'][(i + r) % 5]} stroke={OUT} strokeWidth="1.5" />; })}
            </g>
          ))}
          {/* court floor */}
          <path d="M0 260 L640 260 L640 360 L0 360z" fill="#2E6B8F" />
          <path d="M60 260 L580 260 L640 360 L0 360z" fill="#3A86B8" stroke="#fff" strokeWidth="3" />
          <ellipse cx="320" cy="310" rx="70" ry="22" fill="none" stroke="#fff" strokeWidth="3" />
          <line x1="320" y1="260" x2="320" y2="360" stroke="#fff" strokeWidth="3" />
          {/* hoop on a post */}
          <g stroke={OUT} strokeWidth="4">
            <rect x="560" y="120" width="12" height="150" fill="#9BA8C3" />
            <rect x="510" y="110" width="70" height="48" fill="#FFF6E5" />
            <rect x="528" y="126" width="30" height="22" fill="none" stroke="#EF3E4A" strokeWidth="3" />
            <ellipse cx="532" cy="160" rx="18" ry="5" fill="none" stroke="#EF3E4A" strokeWidth="4" />
          </g>
          <path d="M516 162 l6 22 M532 165 v22 M548 162 l-6 22" stroke="#fff" strokeWidth="2" />
          {/* floodlight */}
          <circle cx="80" cy="60" r="16" fill="#FFF6C8" /><circle cx="80" cy="60" r="40" fill="#FFF6C8" opacity=".15" />
          <rect x="76" y="76" width="8" height="190" fill="#2A1A3E" />
          {/* ball */}
          <circle cx="400" cy="230" r="14" fill="#F28C28" stroke={OUT} strokeWidth="3" />
          <path d="M386 230 h28 M400 216 v28" stroke={OUT} strokeWidth="2" />
        </>,
        ['#1A0F33', '#3A2459'],
      );
  }
}
