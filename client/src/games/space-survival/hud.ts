import { PLAYER_COLORS } from '@shared/catalog';

interface HudState {
  wave: number; maxWaves: number; enemies: number;
  pilots: { name: string; slot: number; hp: number; ammo: number; mag: number; reloading: boolean; special: number; downed: boolean; score: number; connected: boolean; buffs: string[] }[];
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const BUFF: Record<string, string> = { rapid: '⚡', spread: '⫶', shield: '◎' };

export function makeHud(parent: HTMLElement) {
  const root = document.createElement('div');
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#EEF2FF;z-index:5';
  root.innerHTML = `<div data-wave style="position:absolute;top:12px;left:50%;transform:translateX(-50%);background:#05070fcc;border:1px solid #26324F;border-radius:12px;padding:6px 16px;font:700 18px 'Space Grotesk',sans-serif"></div>
    <div data-cards style="position:absolute;bottom:12px;left:12px;right:12px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap"></div>`;
  parent.appendChild(root);
  const waveEl = root.querySelector<HTMLElement>('[data-wave]')!;
  const cards = root.querySelector<HTMLElement>('[data-cards]')!;
  return {
    render(s: HudState) {
      waveEl.innerHTML = `WAVE ${s.wave}<span style="color:#9BA8C3">/${s.maxWaves}</span> <span style="font:600 13px Inter;color:#9BA8C3;margin-left:10px">${s.enemies} hostiles</span>`;
      cards.innerHTML = s.pilots.map((p) => {
        const c = PLAYER_COLORS[p.slot % 4];
        const hpCol = p.hp > 50 ? '#B8F36B' : p.hp > 25 ? '#F3C96B' : '#F25F5C';
        return `<div style="min-width:200px;background:#05070fd9;border:1px solid ${c}66;border-top:3px solid ${c};border-radius:12px;padding:8px 12px;opacity:${p.connected ? 1 : 0.5}">
          <div style="display:flex;justify-content:space-between;font-size:13px"><b style="color:${c}">${esc(p.name)}</b><span style="font:700 15px 'Space Grotesk',sans-serif">${p.score}</span></div>
          ${p.downed ? `<div style="margin-top:6px;font-size:12px;color:#F25F5C;font-weight:700">DOWNED — fly a teammate close to revive</div>` : `
          <div style="margin-top:6px;height:7px;border-radius:9px;background:#26324F;overflow:hidden"><div style="height:100%;width:${p.hp}%;background:${hpCol};transition:width .15s"></div></div>
          <div style="margin-top:6px;display:flex;justify-content:space-between;font-size:11px;color:#9BA8C3">
            <span>${p.reloading ? '<b style="color:#F3C96B">RELOADING</b>' : `AMMO <b style="color:#EEF2FF">${p.ammo}</b>/${p.mag}`}</span>
            <span>${p.buffs.map((b) => `<b style="color:${c}">${BUFF[b]}</b>`).join(' ')}</span>
            <span>SPECIAL <b style="color:${p.special >= 1 ? '#B8F36B' : '#9BA8C3'}">${p.special >= 1 ? 'READY' : Math.floor(p.special * 100) + '%'}</b></span>
          </div>`}</div>`;
      }).join('');
    },
    destroy() { root.remove(); },
  };
}
