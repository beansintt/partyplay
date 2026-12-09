import { Link } from 'react-router-dom';
import { ArrowRight, Gamepad2, Monitor, QrCode, Smartphone, Users, Zap } from 'lucide-react';
import { CATEGORIES, GAMES, getGame } from '@shared/catalog';
import { GameArt } from '../components/GameArt';
import { GameCard, ModeBadge, playersLabel } from '../components/GameCard';
import { PublicRooms } from '../components/PublicRooms';
import { Bubble, TROPA, TropaArt } from '../components/Tropa';
import { Banderitas, PLACES, PinoyScene } from '../components/PinoyScenes';

function Section({ title, kicker, children, action, id }: { title: string; kicker?: string; children: React.ReactNode; action?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mx-auto max-w-7xl px-4 sm:px-6 mt-20 scroll-mt-24">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          {kicker && <div className="inline-block -rotate-2 bg-pula text-white font-display text-lg px-3 py-0.5 rounded-md border-2 border-[#0d0616] shadow-[3px_3px_0_#0d0616] mb-3">{kicker}</div>}
          <h2 className="font-display text-4xl sm:text-5xl">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const featured = getGame('head-ball')!;
  const popular = [...GAMES].sort((a, b) => b.popularity - a.popularity).slice(0, 6);
  const recent = [...GAMES].sort((a, b) => b.addedAt.localeCompare(a.addedAt) || b.popularity - a.popularity).slice(0, 4);
  const heroCast = ['tita-tsinelas', 'kuya-stream', 'totoo-tito', 'petmalu'];
  return (
    <div>
      {/* Hero: barangay court at night with the tropa */}
      <section className="relative overflow-hidden border-b-4 border-[#0d0616]">
        <div className="absolute inset-0"><PinoyScene id="court" /></div>
        <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/80 to-bg/10" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-14 pb-10 sm:pt-20 grid lg:grid-cols-2 gap-10 items-center">
          <div className="rise">
            <span className="inline-block rotate-[-2deg] rounded-md bg-lime px-3 py-1 font-display text-xl text-[#170B24] border-2 border-[#0d0616] shadow-[3px_3px_0_#0d0616]">Walang app, browser lang!</span>
            <h1 className="meme-text mt-6 text-6xl sm:text-8xl leading-[0.95]">
              Isang screen.<br />Lahat ng cellphone.<br /><span className="text-lime">Laro na, tropa!</span>
            </h1>
            <p className="mt-6 text-lg text-ink/90 max-w-lg font-medium">
              Buksan ang PartyPlay sa TV o laptop, pumili ng laro, tapos i-scan ng barkada ang QR code. Instant controller na ang mga cellphone nila — sigawan na lang ang kulang.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/games" className="btn-primary text-xl font-display tracking-wide"><Gamepad2 size={20} /> Laro na!</Link>
              <Link to="/join" className="btn-ghost text-lg"><Smartphone size={18} /> May code ako</Link>
            </div>
          </div>
          <div className="relative h-[340px] sm:h-[420px]" aria-hidden>
            {heroCast.map((id, i) => {
              const m = TROPA.find((t) => t.id === id)!;
              const pos = [{ l: '0%', b: '0%', r: -6 }, { l: '26%', b: '12%', r: 4 }, { l: '50%', b: '0%', r: -3 }, { l: '74%', b: '10%', r: 6 }][i];
              return (
                <div key={id} className="absolute w-[30%]" style={{ left: pos.l, bottom: pos.b, transform: `rotate(${pos.r}deg)` }}>
                  <div className="floaty" style={{ animationDelay: `${i * 0.4}s` }}>
                    {i % 2 === 0 && <Bubble text={m.line} className="absolute -top-14 left-0 whitespace-nowrap text-base sm:text-lg z-10" />}
                    <TropaArt id={id} className="w-full drop-shadow-[0_8px_0_rgba(0,0,0,0.35)]" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <Banderitas className="relative h-10" />
      </section>

      {/* How it works */}
      <Section id="how" kicker="Paano laruin" title="Bukas. Pili. Scan. Laro!">
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { icon: Monitor, t: 'Buksan sa malaking screen', d: 'TV, laptop o monitor — kahit ano basta kita ng lahat.' },
            { icon: Gamepad2, t: 'Pumili ng laro', d: 'Original na mga laro, gawa para sa barkada.' },
            { icon: QrCode, t: 'I-scan ang QR code', d: 'Camera lang ng cellphone. Walang i-install.' },
            { icon: Zap, t: 'Laro na!', d: 'Bawat cellphone, controller na swak sa laro.' },
          ].map((s, i) => (
            <div key={s.t} className="card p-6 wiggle">
              <div className="flex items-center gap-3 mb-4">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-lime text-[#170B24] border-2 border-[#0d0616]"><s.icon size={22} /></span>
                <span className="font-display text-3xl text-muted">0{i + 1}</span>
              </div>
              <h3 className="font-bold text-lg mb-1">{s.t}</h3>
              <p className="text-sm text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Meet the tropa */}
      <Section kicker="Kilalanin" title="Ang Tropa">
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {TROPA.map((m) => (
            <div key={m.id} className="card p-4 text-center wiggle" style={{ borderColor: m.color }}>
              <div className="relative rounded-xl bg-bg3 p-2"><TropaArt id={m.id} className="w-full h-36" /></div>
              <div className="font-display text-2xl mt-3" style={{ color: m.color }}>{m.name}</div>
              <div className="text-xs text-muted">{m.role}</div>
              <div className="mt-2 text-sm font-bold">“{m.line}”</div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">Original na characters ang Tropa — inspired ng Pinoy meme culture, hindi kopya ng totoong tao.</p>
      </Section>

      {/* Featured */}
      <Section kicker="Bida ngayon" title={`Laro ng linggo: ${featured.title}`}>
        <div className="card overflow-hidden grid lg:grid-cols-5">
          <div className="lg:col-span-3 aspect-video lg:aspect-auto"><GameArt game={featured} /></div>
          <div className="lg:col-span-2 p-6 sm:p-8 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2"><span className="chip"><Users size={12} /> {playersLabel(featured)}</span><ModeBadge mode={featured.screenMode} /><span className="chip">{featured.difficulty}</span></div>
            <p className="text-muted">{featured.description}</p>
            <div className="mt-auto flex gap-3">
              <Link to={`/host/${featured.id}`} className="btn-primary"><Gamepad2 size={18} /> Laro na</Link>
              <Link to={`/games/${featured.id}`} className="btn-ghost">Detalye</Link>
            </div>
          </div>
        </div>
      </Section>

      <Section kicker="Patok" title="Paborito ng barkada" action={<Link to="/games" className="text-sm text-lime font-bold flex items-center gap-1">Lahat ng laro <ArrowRight size={14} /></Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{popular.map((g) => <GameCard key={g.id} game={g} />)}</div>
      </Section>

      {/* Famous places */}
      <Section kicker="Mga lugar" title="Sikat na tambayan">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PLACES.map((p) => (
            <div key={p.id} className="card overflow-hidden wiggle">
              <div className="aspect-[4/3]"><PinoyScene id={p.id} /></div>
              <div className="p-3">
                <div className="font-display text-xl">{p.name}</div>
                <div className="text-[11px] text-lime font-bold uppercase tracking-wide">{p.where}</div>
                <div className="text-xs text-muted mt-1">{p.blurb}</div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section kicker="Live" title="Mga bukas na room">
        <PublicRooms />
      </Section>

      <Section kicker="Bago" title="Kakadagdag lang">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recent.map((g) => <GameCard key={g.id} game={g} />)}</div>
      </Section>

      <Section kicker="Hanapin" title="Mga kategorya">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Link key={c} to={`/games?category=${encodeURIComponent(c)}`} className="rounded-xl border-2 border-line bg-bg2 px-4 py-3 text-sm font-bold shadow-[3px_3px_0_#0d0616] hover:border-lime transition">
              {c} <span className="text-muted ml-1">{GAMES.filter((g) => g.categories.includes(c)).length}</span>
            </Link>
          ))}
        </div>
      </Section>
    </div>
  );
}
