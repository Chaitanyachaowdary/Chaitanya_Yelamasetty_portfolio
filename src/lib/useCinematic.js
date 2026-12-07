// src/lib/useCinematic.js
// Site-wide "Normal" vs "Cinematic" mode.
//
// Normal is the default: calm fades, nothing pinned. Cinematic turns on the
// title intro, the hero zoom, the chapter breaks, the 3D card tilt and the
// dialog zoom. The choice is remembered in localStorage and shared by every
// component through one tiny external store, so toggling updates the whole page
// at once without a context provider.
import { useSyncExternalStore } from 'react';

const KEY = 'cy_mode';
const listeners = new Set();

function read() {
  try {
    return localStorage.getItem(KEY) === 'cinematic';
  } catch {
    return false;
  }
}

let cinematic = typeof window !== 'undefined' ? read() : false;

export function setCinematic(next) {
  cinematic = next;
  try {
    localStorage.setItem(KEY, next ? 'cinematic' : 'normal');
  } catch {
    /* not fatal: the mode still applies for this visit */
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export default function useCinematic() {
  return useSyncExternalStore(subscribe, () => cinematic, () => false);
}
