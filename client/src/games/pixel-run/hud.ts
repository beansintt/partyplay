import { PLAYER_COLORS } from '@shared/catalog';

interface HudState {
  elapsed: number;
  remaining: number | null;
  runners: { name: string; slot: number; coins: number; finished: boolean; place: number; connected: boolean; progress: number }[];
}

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
};

/** DOM overlay HUD — crisp at any zoom level and screen size. */
export function makeHud(parent: HTMLElement) {
  const root = document.createElement('div');
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#EEF2FF;z-index:5';
  root.innerHTML = `
    <div data-top style="position:absolute;top:12px;left:12px;right:12px;display:flex;gap:8px;flex-wrap:wrap"></div>
    <div data-timer style="position:absolute;top:12px;left:50%;transform:translateX(-50%);background:#0B1020cc;border:1px solid #26324F;border-radius:12px;padding:6px 14px;font:700 20px 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums"></div>
    <div data-progress style="position:absolute;bottom:14px;left:50%;transform:translateX(-50%);width:min(560px,70%);height:8px;border-radius:99px;background:#141D33cc;border:1px solid #26324F"></div>`;
  parent.appendChild(root);
  const topEl = root.querySelector<HTMLElement>('[data-top]')!;
  const timerEl = root.querySelector<HTMLElement>('[data-timer]')!;
  const progEl = root.querySelector<HTMLElement>('[data-progress]')!;

  return {
    render(s: HudState) {
      topEl.innerHTML = s.runners
        .map((r) => {
          const c = PLAYER_COLORS[r.slot % 4];
          const status = r.finished ? `🏁 #${r.place}` : r.connected ? `● ${r.coins * 10}` : 'reconnecting…';
          return `<div style="background:#0B1020cc;border:1px solid ${c}55;border-left:4px solid ${c};border-radius:10px;padding:5px 10px;font-size:13px;opacity:${r.connected ? 1 : 0.6}">
            <b style="color:${c}">P${r.slot + 1}</b> ${escapeHtml(r.name)} <span style="color:#9BA8C3;margin-left:6px">${status}</span></div>`;
        })
        .join('');
      timerEl.textContent = s.remaining !== null ? `${fmt(s.elapsed)}  ·  ends in ${Math.ceil(s.remaining / 1000)}s` : fmt(s.elapsed);
      progEl.innerHTML = s.runners
        .map((r) => `<div style="position:absolute;top:50%;left:${r.progress * 100}%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:4px;background:${PLAYER_COLORS[r.slot % 4]};border:2px solid #0B1020"></div>`)
        .join('') + `<div style="position:absolute;right:-6px;top:-9px;font-size:14px">🏁</div>`;
    },
    destroy() { root.remove(); },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
