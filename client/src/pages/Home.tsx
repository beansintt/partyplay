import { Link } from 'react-router-dom';
import { ArrowRight, Gamepad2, Monitor, QrCode, Smartphone, Sparkles, Users, Zap } from 'lucide-react';
import { CATEGORIES, GAMES, getGame } from '@shared/catalog';
import { GameArt } from '../components/GameArt';
import { GameCard, ModeBadge, playersLabel } from '../components/GameCard';
import { PublicRooms } from '../components/PublicRooms';

function Section({ title, kicker, children, action, id }: { title: string; kicker?: string; children: React.ReactNode; action?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mx-auto max-w-7xl px-4 sm:px-6 mt-20 scroll-mt-24">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          {kicker && <div className="text-lime text-xs font-semibold uppercase tracking-widest mb-2">{kicker}</div>}
          <h2 className="font-display text-2xl sm:text-3xl font-bold">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const featured = getGame('pixel-run')!;
  const popular = [...GAMES].sort((a, b) => b.popularity - a.popularity).slice(0, 3);
  const recent = [...GAMES].sort((a, b) => b.addedAt.localeCompare(a.addedAt) || a.title.localeCompare(b.title)).slice(0, 4);
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line/60">
        <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'radial-gradient(circle at 80% 20%, #6384A533, transparent 40%), radial-gradient(circle at 10% 90%, #B8F36B1a, transparent 35%)' }} />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div className="rise">
            <span className="chip mb-6"><Sparkles size={12} className="text-lime" /> No app download — just a browser</span>
            <h1 className="font-display text-4xl sm:text-6xl font-bold leading-[1.05]">
              One screen.<br />Every phone.<br /><span className="text-lime">Everyone plays.</span>
            </h1>
            <p className="mt-6 text-lg text-muted max-w-lg">
              Open PartyPlay on a TV or laptop, pick a game, and let your friends scan the QR code. Their phones instantly become wireless controllers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/games" className="btn-primary text-base"><Gamepad2 size={18} /> Play now</Link>
              <Link to="/join" className="btn-ghost text-base"><Smartphone size={18} /> I have a room code</Link>
            </div>
          </div>
          {/* Concept illustration: TV + phones */}
          <div className="relative rise" style={{ animationDelay: '.1s' }} aria-hidden>
            <div className="card p-3 shadow-2xl shadow-black/40">
              <div className="rounded-xl overflow-hidden aspect-video"><GameArt game={featured} /></div>
              <div className="h-3 w-24 mx-auto mt-3 rounded-full bg-bg3" />
            </div>
            {['#B8F36B', '#6BC9F3', '#F3C96B'].map((c, i) => (
              <div key={c} className="absolute -bottom-8 w-20 sm:w-24 aspect-[9/16] rounded-2xl border-2 border-line bg-bg2 p-2 flex flex-col justify-end shadow-xl"
                style={{ left: `${12 + i * 30}%`, transform: `rotate(${(i - 1) * 8}deg)` }}>
                <div className="flex justify-between items-end">
                  <span className="h-6 w-6 rounded-full border-2" style={{ borderColor: c }} />
                  <span className="h-8 w-8 rounded-full" style={{ background: c }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <Section id="how" kicker="How it works" title="Open. Pick a game. Scan. Play together.">
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { icon: Monitor, t: 'Open on the big screen', d: 'Load PartyPlay on a TV, laptop or monitor everyone can see.' },
            { icon: Gamepad2, t: 'Pick a game', d: 'Choose from original arcade games built for groups.' },
            { icon: QrCode, t: 'Scan the QR code', d: 'Friends point their phone camera at the screen. No install.' },
            { icon: Zap, t: 'Play together', d: 'Each phone becomes a controller made for that game.' },
          ].map((s, i) => (
            <div key={s.t} className="card p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-bg3 text-lime"><s.icon size={20} /></span>
                <span className="font-display text-muted text-sm">0{i + 1}</span>
              </div>
              <h3 className="font-semibold mb-1">{s.t}</h3>
              <p className="text-sm text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Featured */}
      <Section kicker="Featured" title="Now playing: Pixel Run">
        <div className="card overflow-hidden grid lg:grid-cols-5">
          <div className="lg:col-span-3 aspect-video lg:aspect-auto"><GameArt game={featured} /></div>
          <div className="lg:col-span-2 p-6 sm:p-8 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2"><span className="chip"><Users size={12} /> {playersLabel(featured)}</span><ModeBadge mode={featured.screenMode} /><span className="chip">{featured.difficulty}</span></div>
            <p className="text-muted">{featured.description}</p>
            <div className="mt-auto flex gap-3">
              <Link to={`/host/${featured.id}`} className="btn-primary"><Gamepad2 size={18} /> Play Pixel Run</Link>
              <Link to={`/games/${featured.id}`} className="btn-ghost">Details</Link>
            </div>
          </div>
        </div>
      </Section>

      <Section kicker="Popular" title="Crowd favorites" action={<Link to="/games" className="text-sm text-lime font-semibold flex items-center gap-1">All games <ArrowRight size={14} /></Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{popular.map((g) => <GameCard key={g.id} game={g} />)}</div>
      </Section>

      <Section kicker="Live" title="Public rooms you can join">
        <PublicRooms />
      </Section>

      <Section kicker="Multiplayer picks" title="What should we play?">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { t: 'Playing solo or with one friend', ids: ['pixel-run', 'arena-fighters'] },
            { t: 'Three or four players', ids: ['battle-blocks', 'pixel-run'] },
            { t: 'Quick rounds between chats', ids: ['color-clash', 'battle-blocks'] },
          ].map((r) => (
            <div key={r.t} className="card p-5">
              <div className="font-semibold mb-3">{r.t}</div>
              <div className="flex flex-col gap-2">
                {r.ids.map((id) => getGame(id)!).map((g) => (
                  <Link key={g.id} to={`/games/${g.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-bg3">
                    <div className="h-10 w-16 rounded-lg overflow-hidden shrink-0"><GameArt game={g} /></div>
                    <div className="flex-1"><div className="text-sm font-semibold">{g.title}</div><div className="text-xs text-muted">{playersLabel(g)}</div></div>
                    {g.status !== 'playable' && <span className="chip">Soon</span>}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section kicker="New" title="Recently added">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recent.map((g) => <GameCard key={g.id} game={g} />)}</div>
      </Section>

      <Section kicker="Browse" title="Categories">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Link key={c} to={`/games?category=${encodeURIComponent(c)}`} className="rounded-xl border border-line bg-bg2 px-4 py-3 text-sm font-medium hover:border-lime transition">
              {c} <span className="text-muted ml-1">{GAMES.filter((g) => g.categories.includes(c)).length}</span>
            </Link>
          ))}
        </div>
      </Section>
    </div>
  );
}
