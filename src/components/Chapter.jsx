// src/components/Chapter.jsx
// Film-style chapter break between sections: one giant edge-to-edge word (half
// solid, half outline) drifting sideways with scroll, a soft beam of light
// behind it, and a short italic subtitle line.
//
// Accessibility: the giant word is decoration (aria-hidden); the subtitle is
// real text. Under reduced motion the word does not drift. Only transform is
// animated.
import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import useCinematic from '../lib/useCinematic';

export default function Chapter(props) {
  // Chapter breaks exist only in cinematic mode.
  return useCinematic() ? <ChapterBand {...props} /> : null;
}

function ChapterBand({ word, line }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const x = useTransform(scrollYProgress, [0, 1], ['12%', '-12%']);
  const beam = useTransform(scrollYProgress, [0, 0.5, 1], [0.2, 1, 0.2]);

  const cut = Math.ceil(word.length / 2);
  const solid = word.slice(0, cut);
  const outline = word.slice(cut);

  return (
    <div
      ref={ref}
      className="relative ml-[calc(50%-50vw)] w-screen overflow-hidden py-24 md:py-36"
    >
      {/* Beam of light behind the word. Decorative. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-[38vw] max-w-[520px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgb(var(--c-accent)/0.35),rgb(var(--c-accent-hover)/0.12)_40%,transparent_70%)] blur-2xl"
        style={reduce ? undefined : { opacity: beam }}
      />

      <motion.p
        aria-hidden="true"
        className="relative whitespace-nowrap text-center text-[22vw] font-extrabold leading-[0.85] tracking-tightest select-none"
        style={reduce ? undefined : { x }}
      >
        <span className="text-light-gray">{solid}</span>
        <span className="chapter-outline">{outline}</span>
      </motion.p>

      <p className="relative mx-auto mt-6 max-w-xl px-6 text-center font-serif text-xl md:text-2xl italic text-light-gray">
        {line}
      </p>
    </div>
  );
}
