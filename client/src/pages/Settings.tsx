import { Accessibility, Gamepad2, Maximize, Monitor, RotateCcw, User, Volume2 } from 'lucide-react';
import { resetSettings, updateSettings, useSettings, type Settings as S } from '../lib/settings';
import { sfx } from '../lib/sfx';

function Toggle({ k, label, hint }: { k: keyof S; label: string; hint?: string }) {
  const s = useSettings();
  const on = s[k] as boolean;
  return (
    <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      <button role="switch" aria-checked={on} onClick={() => updateSettings({ [k]: !on } as Partial<S>)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-lime' : 'bg-bg3 border border-line'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-ink transition-all ${on ? 'left-6 bg-bg' : 'left-1'}`} style={on ? { background: '#0B1020' } : undefined} />
      </button>
    </label>
  );
}

function Panel({ icon: Icon, title, children }: { icon: typeof Volume2; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="font-display text-lg font-bold mb-2 flex items-center gap-2"><Icon size={18} className="text-lime" /> {title}</h2>
      <div className="divide-y divide-line/60">{children}</div>
    </section>
  );
}

export default function Settings() {
  const s = useSettings();
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl sm:text-4xl font-bold">Settings</h1>
        <button className="btn-ghost text-sm py-2" onClick={() => resetSettings()}><RotateCcw size={16} /> Reset</button>
      </div>
      <p className="text-muted mt-2 text-sm">Saved on this device.</p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Panel icon={Volume2} title="Sound">
          <label className="block py-3">
            <span className="font-medium">Master volume <span className="text-muted">{Math.round(s.masterVolume * 100)}%</span></span>
            <input type="range" min={0} max={1} step={0.05} value={s.masterVolume} className="w-full accent-lime mt-2"
              onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })} onPointerUp={() => sfx.coin()} />
          </label>
          <Toggle k="sfx" label="Sound effects" />
        </Panel>
        <Panel icon={Monitor} title="Display">
          <Toggle k="showFps" label="Show FPS counter" hint="Displayed in the corner during games." />
          <Toggle k="reduceMotion" label="Reduce motion" hint="Minimises interface animations." />
        </Panel>
        <Panel icon={Maximize} title="Fullscreen">
          <Toggle k="autoFullscreen" label="Go fullscreen when a game starts" hint="Press F or use the toolbar to toggle anytime." />
        </Panel>
        <Panel icon={Gamepad2} title="Controller (on phones)">
          <Toggle k="vibration" label="Vibration feedback" hint="Short buzz on button press and in-game hits." />
          <Toggle k="swapHands" label="Left-handed layout" hint="Swap the left and right control clusters." />
          <label className="block py-3">
            <span className="font-medium">Button size <span className="text-muted">{Math.round(s.buttonScale * 100)}%</span></span>
            <input type="range" min={0.8} max={1.3} step={0.05} value={s.buttonScale} className="w-full accent-lime mt-2" onChange={(e) => updateSettings({ buttonScale: Number(e.target.value) })} />
          </label>
        </Panel>
        <Panel icon={Accessibility} title="Accessibility">
          <Toggle k="largeText" label="Larger text" />
          <Toggle k="reduceMotion" label="Reduce motion" />
        </Panel>
        <Panel icon={User} title="Account & network">
          <label className="block py-3">
            <span className="font-medium">Default display name</span>
            <span className="block text-xs text-muted mb-2">Pre-filled when you join from this device.</span>
            <input className="input" maxLength={16} value={s.displayName} onChange={(e) => updateSettings({ displayName: e.target.value })} placeholder="Player" />
          </label>
          <label className="block py-3">
            <span className="font-medium">Join link address</span>
            <span className="block text-xs text-muted mb-2">Advanced. If phones can't open the QR link (e.g. you're on localhost), enter this computer's network address, like http://192.168.1.20:5173</span>
            <input className="input font-mono text-sm" value={s.joinBaseUrl} onChange={(e) => updateSettings({ joinBaseUrl: e.target.value })} placeholder={window.location.origin} />
          </label>
        </Panel>
      </div>
    </div>
  );
}
