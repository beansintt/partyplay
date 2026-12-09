import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Gamepad2, Menu, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BRAND } from '@shared/catalog';

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/games', label: 'Arcade' },
  { to: '/leaderboards', label: 'Leaderboards' },
  { to: '/settings', label: 'Settings' },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime text-bg"><Gamepad2 size={20} /></span>
      {BRAND.name}
    </Link>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/85 backdrop-blur">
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
            <Link to="/join" className="btn-ghost py-2 text-sm"><Smartphone size={16} /> Join with code</Link>
            <Link to="/games" className="btn-primary py-2 text-sm">Play now</Link>
          </div>
          <button className="ml-auto md:hidden btn-ghost p-2" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        {open && (
          <nav className="md:hidden border-t border-line px-4 py-3 flex flex-col gap-1">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className="px-3 py-3 rounded-lg text-muted hover:text-ink hover:bg-bg2">{n.label}</NavLink>)}
            <Link to="/join" className="btn-ghost mt-2"><Smartphone size={16} /> Join with code</Link>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line/60 mt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid gap-8 sm:grid-cols-3 text-sm">
          <div className="space-y-3"><Logo /><p className="text-muted max-w-xs">{BRAND.tagline} Original browser games — your phone is the controller. No app download.</p></div>
          <div className="space-y-2"><div className="font-semibold">Play</div>
            <Link className="block text-muted hover:text-ink" to="/games">Arcade library</Link>
            <Link className="block text-muted hover:text-ink" to="/join">Join a room</Link>
            <Link className="block text-muted hover:text-ink" to="/leaderboards">Leaderboards</Link></div>
          <div className="space-y-2"><div className="font-semibold">Help</div>
            <a className="block text-muted hover:text-ink" href="/#how">How it works</a>
            <Link className="block text-muted hover:text-ink" to="/settings">Settings</Link></div>
        </div>
        <div className="text-center text-xs text-muted pb-8">© {new Date().getFullYear()} {BRAND.name}. All games are original works.</div>
      </footer>
    </div>
  );
}
