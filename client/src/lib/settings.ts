import { useSyncExternalStore } from 'react';

export interface Settings {
  masterVolume: number; // 0..1
  sfx: boolean;
  music: boolean;
  reduceMotion: boolean;
  largeText: boolean;
  showFps: boolean;
  autoFullscreen: boolean;
  vibration: boolean;
  swapHands: boolean;
  buttonScale: number; // 0.8..1.3
  displayName: string;
  joinBaseUrl: string; // override for the QR link, e.g. http://192.168.1.20:5173
}

const DEFAULTS: Settings = {
  masterVolume: 0.7, sfx: true, music: true, reduceMotion: false, largeText: false, showFps: false,
  autoFullscreen: true, vibration: true, swapHands: false, buttonScale: 1, displayName: '', joinBaseUrl: '',
};
const KEY = 'partyplay:settings';
let current: Settings = load();
const listeners = new Set<() => void>();

function load(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; }
}
function applyDocument(s: Settings) {
  document.documentElement.classList.toggle('reduce-motion', s.reduceMotion);
  document.documentElement.classList.toggle('large-text', s.largeText);
}
applyDocument(current);

export const getSettings = () => current;
export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  applyDocument(current);
  listeners.forEach((l) => l());
}
export function resetSettings() { updateSettings(DEFAULTS); }
export function useSettings(): Settings {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
}

/** Base URL encoded in the QR code. */
export function joinBase(): string {
  const o = current.joinBaseUrl.trim().replace(/\/+$/, '');
  return o || window.location.origin;
}
