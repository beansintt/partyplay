import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { ControlDef, ControllerLayout, PlayerInput } from '@shared/catalog';

const ICONS = { left: ChevronLeft, right: ChevronRight, up: ChevronUp, down: ChevronDown } as const;

interface Props {
  layout: ControllerLayout;
  onInput?: (i: PlayerInput) => void;
  preview?: boolean;
  scale?: number;
  swapHands?: boolean;
  vibrate?: boolean;
  accent?: string;
}

/**
 * Multitouch controller surface. Every pointer is hit-tested against the buttons,
 * so a thumb can slide from Left to Right without lifting. A pointer that starts on
 * a stick stays locked to that stick until it lifts.
 */
export function ControllerPad({ layout, onInput, preview, scale = 1, swapHands, vibrate = true, accent = '#B8F36B' }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerButton = useRef(new Map<number, string>());
  const pointerStick = useRef(new Map<number, { id: string; cx: number; cy: number; r: number }>());
  const held = useRef(new Set<string>());
  const [pressed, setPressed] = useState<Set<string>>(new Set());
  const [knobs, setKnobs] = useState<Record<string, { x: number; y: number }>>({});
  const lastStickSend = useRef<Record<string, number>>({});
  const emit = useRef(onInput);
  emit.current = onInput;

  const sync = useCallback(() => {
    const now = new Set(pointerButton.current.values());
    for (const id of now) if (!held.current.has(id)) {
      emit.current?.({ t: 'b', id, d: true });
      if (vibrate && navigator.vibrate) navigator.vibrate(8);
    }
    for (const id of held.current) if (!now.has(id)) emit.current?.({ t: 'b', id, d: false });
    held.current = now;
    setPressed(new Set(now));
  }, [vibrate]);

  const releaseAll = useCallback(() => {
    pointerButton.current.clear();
    for (const s of pointerStick.current.values()) emit.current?.({ t: 's', id: s.id, x: 0, y: 0 });
    pointerStick.current.clear();
    setKnobs({});
    sync();
  }, [sync]);

  useEffect(() => {
    if (preview) return;
    const onHide = () => releaseAll();
    window.addEventListener('blur', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('blur', onHide); document.removeEventListener('visibilitychange', onHide); releaseAll(); };
  }, [preview, releaseAll]);

  const hit = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-ctl]');
    return el && rootRef.current?.contains(el) ? el.dataset.ctl! : null;
  };

  const stickMove = (pid: number, x: number, y: number) => {
    const s = pointerStick.current.get(pid);
    if (!s) return;
    let dx = (x - s.cx) / s.r, dy = (y - s.cy) / s.r;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    const v = { x: Math.round(dx * 100) / 100, y: Math.round(dy * 100) / 100 };
    setKnobs((k) => ({ ...k, [s.id]: v }));
    const t = performance.now();
    if (t - (lastStickSend.current[s.id] ?? 0) > 30) { // ~33 updates/sec max
      lastStickSend.current[s.id] = t;
      emit.current?.({ t: 's', id: s.id, x: v.x, y: v.y });
    }
  };

  const onDown = (e: React.PointerEvent) => {
    if (preview) return;
    e.preventDefault();
    const stickEl = (e.target as HTMLElement).closest<HTMLElement>('[data-stick]');
    if (stickEl) {
      const r = stickEl.getBoundingClientRect();
      pointerStick.current.set(e.pointerId, { id: stickEl.dataset.stick!, cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2 - 10 });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      stickMove(e.pointerId, e.clientX, e.clientY);
      return;
    }
    const id = hit(e.clientX, e.clientY);
    if (id) pointerButton.current.set(e.pointerId, id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    sync();
  };
  const onMove = (e: React.PointerEvent) => {
    if (preview) return;
    if (pointerStick.current.has(e.pointerId)) return stickMove(e.pointerId, e.clientX, e.clientY);
    if (!(e.buttons || e.pointerType === 'touch')) return;
    const id = hit(e.clientX, e.clientY);
    const prev = pointerButton.current.get(e.pointerId);
    if (id === prev) return;
    if (id) pointerButton.current.set(e.pointerId, id); else pointerButton.current.delete(e.pointerId);
    sync();
  };
  const onUp = (e: React.PointerEvent) => {
    if (preview) return;
    const s = pointerStick.current.get(e.pointerId);
    if (s) {
      pointerStick.current.delete(e.pointerId);
      setKnobs((k) => ({ ...k, [s.id]: { x: 0, y: 0 } }));
      emit.current?.({ t: 's', id: s.id, x: 0, y: 0 });
      return;
    }
    pointerButton.current.delete(e.pointerId);
    sync();
  };

  const areas: Record<'left' | 'right' | 'center', ControlDef[]> = { left: [], right: [], center: [] };
  for (const c of layout.controls) areas[c.area].push(c);
  const [L, R] = swapHands ? [areas.right, areas.left] : [areas.left, areas.right];
  const u = (v: number) => `calc(${v}vmin * ${scale})`;
  const sizeOf = (c: ControlDef) => (c.kind === 'button' ? ({ lg: 26, md: 20, sm: 13 } as const)[c.size ?? 'md'] : 40);

  const renderControl = (c: ControlDef) => {
    if (c.kind === 'stick') {
      const k = knobs[c.id] ?? { x: 0, y: 0 };
      const S = preview ? 90 : undefined;
      return (
        <div key={c.id} data-stick={c.id} className="relative rounded-full border-2 border-line bg-bg2/80 shrink-0" style={{ width: S ?? u(40), height: S ?? u(40) }}>
          <div className="absolute inset-[30%] rounded-full shadow-lg transition-transform duration-75" style={{ background: accent, transform: `translate(${k.x * 90}%, ${k.y * 90}%)` }} />
        </div>
      );
    }
    const Icon = c.icon ? ICONS[c.icon as keyof typeof ICONS] : null;
    const on = pressed.has(c.id);
    const s = sizeOf(c);
    const S = preview ? s * 2.4 : undefined;
    return (
      <div
        key={c.id}
        data-ctl={c.id}
        className="grid place-items-center rounded-full font-display font-bold select-none shrink-0 border-2 transition-[transform,filter] duration-75"
        style={{
          width: S ?? u(s), height: S ?? u(s),
          fontSize: S ? 11 : u(s / 6.5),
          background: on ? (c.color ?? '#EEF2FF') : `${c.color ?? '#26324F'}${c.color ? '33' : ''}`,
          borderColor: c.color ?? '#26324F',
          color: on ? '#0B1020' : (c.color ?? '#EEF2FF'),
          transform: on ? 'scale(0.92)' : undefined,
        }}
      >
        {Icon ? <Icon style={{ width: '45%', height: '45%' }} strokeWidth={3} /> : c.label}
      </div>
    );
  };

  const cluster = (list: ControlDef[], side: 'left' | 'right') => {
    const isDpad = list.length === 4 && list.every((c) => c.kind === 'button' && ['up', 'down', 'left', 'right'].includes(c.id));
    if (isDpad) {
      const by = Object.fromEntries(list.map((c) => [c.id, c]));
      return (
        <div className="grid grid-cols-3 gap-1">
          <div />{renderControl(by.up)}<div />
          {renderControl(by.left)}<div />{renderControl(by.right)}
          <div />{renderControl(by.down)}<div />
        </div>
      );
    }
    return <div className={`flex items-end gap-[3vmin] ${side === 'right' ? 'flex-row' : 'flex-row'}`} style={{ gap: preview ? 12 : undefined }}>{list.map(renderControl)}</div>;
  };

  return (
    <div
      ref={rootRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative w-full h-full flex items-center justify-between ${preview ? 'p-4' : 'px-[5vmin] py-[4vmin]'}`}
      style={{ touchAction: 'none' }}
    >
      {cluster(L, 'left')}
      {areas.center.length > 0 && <div className="absolute left-1/2 -translate-x-1/2 bottom-[6%] flex gap-3">{areas.center.map(renderControl)}</div>}
      {cluster(R, 'right')}
    </div>
  );
}
