// src/components/Loader.jsx
// Cinematic title sequence: letterbox bars open, the name fades in, the
// one-line claim reveals word by word, then the camera pushes through the card
// to reveal the site. Shows once per browser session.
//
// Accessibility contract:
//   - reduced motion (or a repeat visit) → never shown, returns null at once
//   - a visible "Skip intro" button gets focus on open; Esc also skips
//   - when it ends, focus moves to #main-content so keyboard and screen-reader
//     users start at the content, not at the top of a page they cannot see
//   - under 3 s, so it is not "moving content" under WCAG 2.2.2
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, animate, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import useOverlayLock from '../lib/useOverlayLock';
import useCinematic from '../lib/useCinematic';

const SEEN_KEY = 'cy_intro_seen';
const DURATION_MS = 2700;
const LINE = 'I build software that blind people use to do their jobs.';
const ease = [0.22, 1, 0.36, 1];

function Counter() {
  const n = useMotionValue(0);
  const text = useTransform(n, (v) => String(Math.round(v)).padStart(3, '0'));
  useEffect(() => {
    const controls = animate(n, 100, { duration: (DURATION_MS - 300) / 1000, ease: 'easeInOut' });
    return () => controls.stop();
  }, [n]);
  return (
    <motion.span
      aria-hidden="true"
      className="absolute bottom-[13%] left-4 sm:left-8 z-20 text-5xl sm:text-7xl font-extrabold tabular-nums tracking-tightest text-white/90"
    >
      {text}
    </motion.span>
  );
}

export default function Loader() {
  const reduce = useReducedMotion();
  const cinematic = useCinematic();
  const [show, setShow] = useState(false);
  const skipRef = useRef(null);
  const endedRef = useRef(false);

  const end = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setShow(false);
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch { /* ignore */ }
    // normal mode, repeat visit or reduced motion → no intro
    if (!cinematic || seen || reduce) return undefined;
    setShow(true);
    const t = setTimeout(end, DURATION_MS);
    return () => clearTimeout(t);
  }, [cinematic, reduce, end]);

  useEffect(() => {
    if (!show) return undefined;
    skipRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') end(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show, end]);

  useOverlayLock(show);

  return (
    <AnimatePresence onExitComplete={() => document.getElementById('main-content')?.focus({ preventScroll: true })}>
      {show && (
        <motion.div
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-black"
          role="region"
          aria-label="Intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.12 }}
          transition={{ duration: 0.7, ease }}
        >
          {/* Soft key light behind the title. Decorative. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(var(--c-accent)/0.22),transparent_65%)]"
          />

          {/* Letterbox bars: start closed, open to a film frame. */}
          <motion.div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 z-10 bg-black"
            initial={{ height: '50%' }}
            animate={{ height: '11%' }}
            transition={{ duration: 0.7, ease }}
          />
          <motion.div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 z-10 bg-black"
            initial={{ height: '50%' }}
            animate={{ height: '11%' }}
            transition={{ duration: 0.7, ease }}
          />

          <div className="relative px-6 text-center">
            <motion.p
              className="text-sm sm:text-base uppercase tracking-[0.3em] text-medium-gray"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
            >
              Chaitanya Yelamasetty
            </motion.p>
            <p className="mx-auto mt-5 max-w-[18ch] text-3xl sm:text-5xl font-extrabold leading-[1.05] tracking-tightest text-white">
              {LINE.split(' ').map((word, i) => (
                <motion.span
                  key={`${word}-${i}`}
                  className="inline-block mr-[0.25em]"
                  initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ delay: 0.8 + i * 0.07, duration: 0.5, ease }}
                >
                  {word}
                </motion.span>
              ))}
            </p>
          </div>

          {/* Count-up to 100 over the length of the intro. Decorative. */}
          <Counter />

          <button
            ref={skipRef}
            type="button"
            onClick={end}
            className="absolute bottom-[13%] right-4 sm:right-8 z-20 min-h-[44px] rounded-full border border-white/40 px-5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
