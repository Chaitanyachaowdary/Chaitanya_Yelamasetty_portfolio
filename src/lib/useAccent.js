// src/lib/useAccent.js
// Site-wide accent palette (gold by default), stored in localStorage and set
// as <html data-accent>. Every colour reads CSS tokens, so one attribute
// recolours the whole site. index.html applies the stored value before paint.
// Palettes are inspired by the portfolios reviewed in Dec 2026; every one
// passes WCAG AA (4.5:1) for text in both themes (see index.css).
import { useSyncExternalStore } from 'react';
import withViewTransition from './viewTransition';

export const PALETTES = [
  { id: 'gold', label: 'Gold', swatch: '#f5b545' },
  { id: 'crimson', label: 'Crimson', swatch: '#ff5468' },
  { id: 'cyan', label: 'Cyan', swatch: '#3fd2f2' },
  { id: 'violet', label: 'Violet', swatch: '#b69cff' },
  { id: 'emerald', label: 'Emerald', swatch: '#3ddc97' },
  { id: 'butter', label: 'Butter', swatch: '#ffec99' },
];
const KEY = 'cy_accent';
const IDS = new Set(PALETTES.map((p) => p.id));
const listeners = new Set();

function read() {
  try {
    const v = localStorage.getItem(KEY);
    return IDS.has(v) ? v : 'gold';
  } catch {
    return 'gold';
  }
}
let accent = typeof window !== 'undefined' ? read() : 'gold';

export function setAccent(next, event) {
  if (!IDS.has(next) || next === accent) return;
  withViewTransition(() => {
    accent = next;
    document.documentElement.setAttribute('data-accent', next);
    listeners.forEach((fn) => fn());
  }, event);
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* not fatal: the colour still applies for this visit */
  }
}

// Current accent as a CSS colour, for canvas and props that cannot use var().
export function accentColor(token = '--c-accent') {
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return v ? `rgb(${v})` : '#f5b545';
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export default function useAccent() {
  return useSyncExternalStore(subscribe, () => accent, () => 'gold');
}
