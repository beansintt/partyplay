import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Layout } from './components/Layout';
import Home from './pages/Home';

// Route-level code splitting keeps the first load light; Phaser only loads with a game.
const Library = lazy(() => import('./pages/Library'));
const GameDetails = lazy(() => import('./pages/GameDetails'));
const Host = lazy(() => import('./pages/Host'));
const Join = lazy(() => import('./pages/Join'));
const Controller = lazy(() => import('./pages/Controller'));
const Leaderboards = lazy(() => import('./pages/Leaderboards'));
const Settings = lazy(() => import('./pages/Settings'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Fallback = () => <div className="min-h-[50vh] grid place-items-center text-muted">Loading…</div>;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="games" element={<Library />} />
            <Route path="games/:id" element={<GameDetails />} />
            <Route path="join" element={<Join />} />
            <Route path="leaderboards" element={<Leaderboards />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          {/* Full-screen experiences without site chrome */}
          <Route path="host/:gameId" element={<Host />} />
          <Route path="play/:code" element={<Controller />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
