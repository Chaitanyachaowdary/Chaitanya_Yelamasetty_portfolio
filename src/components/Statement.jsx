// src/components/Statement.jsx
// A large statement whose words light up one by one as it scrolls through the
// screen (split by word, never by letter, so screen readers read it normally).
// Both modes. Under reduced motion every word is fully lit from the start.
import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import useCinematic from '../lib/useCinematic';

const TEXT =
  'I build software that blind people use to do their jobs. Accessible from the first sprint, working offline when the network drops, and shipped to production end to end.';
// Words drawn in the accent colour once lit.
const KEY = new Set(['blind', 'jobs.', 'offline', 'production']);

function Word({ word, i, n, progress, glow }) {
  const start = i / n;
  const opacity = useTransform(progress, [start, start + 1 / n], [0.16, 1]);
  return (
    <motion.span style={{ opacity }} className={KEY.has(word) ? `font-serif italic font-semibold text-accent${glow ? ' glow-text' : ''}` : undefined}>
      {word}{' '}
    </motion.span>
  );
}

export default function Statement() {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const cinematic = useCinematic();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: cinematic ? ['start 0.85', 'end 0.45'] : ['start 0.9', 'end 0.6'],
  });
  const words = TEXT.split(' ');

  return (
    <section ref={ref} aria-label="In short" className="relative py-24 md:py-40">
      <p className="mx-auto max-w-5xl text-3xl sm:text-5xl md:text-6xl font-extrabold leading-[1.1] tracking-tightest text-light-gray">
        {reduce
          ? TEXT
          : words.map((w, i) => <Word key={`${w}-${i}`} word={w} i={i} n={words.length} progress={scrollYProgress} glow={cinematic} />)}
      </p>
    </section>
  );
}
