// src/lib/voice.js
// Picks the most natural English voice the visitor's device already has, for
// free and with no download: neural "Natural" voices (Edge, Windows), Google's
// network voices (Chrome), Apple's Premium/Enhanced voices, then good standard
// ones. Joke voices (Bubbles, Zarvox, Bells, ...) are never picked.

const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;

// Higher score = better. Indian English gets a small bonus (his audience).
function score(v) {
  if (!/^en(-|_|$)/i.test(v.lang) || NOVELTY.test(v.name)) return -1;
  let s = 0;
  if (/natural|neural/i.test(v.name)) s += 100;
  else if (/^Google .*English/i.test(v.name)) s += 80;
  else if (/premium|enhanced|siri/i.test(v.name)) s += 70;
  else if (/^(Samantha|Daniel|Karen|Moira|Serena|Rishi|Veena|Isha)\b/i.test(v.name)) s += 40;
  else s += 10;
  if (/en[-_]IN/i.test(v.lang)) s += 8;
  else if (/en[-_](GB|US)/i.test(v.lang)) s += 4;
  return s;
}

let cached = null;

export function bestVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (cached) return cached;
  const voices = window.speechSynthesis.getVoices();
  let best = null;
  let bestScore = -1;
  for (const v of voices) {
    const sc = score(v);
    if (sc > bestScore) { best = v; bestScore = sc; }
  }
  if (best) cached = best;
  return best;
}

// Voices load late in Chrome: forget the cached pick when the list changes.
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.addEventListener?.('voiceschanged', () => { cached = null; });
}

// Text that reads well aloud: no emoji, no URLs, dashes become pauses.
export function forSpeech(text) {
  return String(text)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\u{FE0F}/gu, '') // emoji variation selector, removed on its own
    .replace(/\s[—–]\s/g, ', ')
    .replace(/[*_`#]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
