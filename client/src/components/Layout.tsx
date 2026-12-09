import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Gamepad2, Menu, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BRAND } from '@shared/catalog';
import { Banderitas } from './PinoyScenes';

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/games', label: 'Mga Laro' },
  { to: '/leaderboards', label: 'Top Tropa' },
  { to: '/settings', label: 'Settings' },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-3xl wiggle">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime text-[#170B24] border-2 border-[#0d0616] shadow-[2px_2px_0_#0d0616] -rotate-6"><Gamepad2 size={22} /></span>
      <span>Party<span className="text-lime">Play</span></span>
    </Link>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b-4 border-[#0d0616] bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center gap-6">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 ml-4">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `px-3 py-2 rounded-lg text-sm font-medium transition ${isActive ? 'text-ink bg-bg2' : 'text-muted hover:text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto hidden md:flex items-center gap-2">
            <Link to="/join" className="btn-ghost py-2 text-sm"><Smartphone size={16} /> May code? Sali na</Link>
            <Link to="/games" className="btn-primary py-2 font-display text-lg tracking-wide">Laro na!</Link>
          </div>
          <button className="ml-auto md:hidden btn-ghost p-2" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        {open && (
          <nav className="md:hidden border-t border-line px-4 py-3 flex flex-col gap-1">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className="px-3 py-3 rounded-lg text-muted hover:text-ink hover:bg-bg2">{n.label}</NavLink>)}
            <Link to="/join" className="btn-ghost mt-2"><Smartphone size={16} /> May code? Sali na</Link>
          </nav>
        )}
        <Banderitas className="absolute left-0 right-0 -bottom-8 h-8 pointer-events-none" count={40} />
      </header>
      <main className="flex-1 pt-8"><Outlet /></main>
      <footer className="border-t border-line/60 mt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid gap-8 sm:grid-cols-3 text-sm">
          <div className="space-y-3"><Logo /><p className="text-muted max-w-xs">{BRAND.tagline} Original na browser games — cellphone mo ang controller. Walang download.</p></div>
          <div className="space-y-2"><div className="font-display text-xl">Laro</div>
            <Link className="block text-muted hover:text-ink" to="/games">Lahat ng laro</Link>
            <Link className="block text-muted hover:text-ink" to="/join">Sumali sa room</Link>
            <Link className="block text-muted hover:text-ink" to="/leaderboards">Top Tropa</Link></div>
          <div className="space-y-2"><div className="font-display text-xl">Tulong</div>
            <a className="block text-muted hover:text-ink" href="/#how">Paano laruin</a>
            <Link className="block text-muted hover:text-ink" to="/settings">Settings</Link></div>
        </div>
        <div className="text-center text-xs text-muted pb-8">© {new Date().getFullYear()} {BRAND.name}. Gawa ng Pinoy para sa barkada. Lahat ng laro at characters ay original.</div>
      </footer>
    </div>
  );
}
