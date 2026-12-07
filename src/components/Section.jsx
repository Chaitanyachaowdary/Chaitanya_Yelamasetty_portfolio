// src/components/Section.jsx

import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import ScrambleText from './ScrambleText';
import useCinematic from '../lib/useCinematic';

// viewport.amount is 'some' (fire as soon as any part is visible) rather than a
// fraction. A fraction is a trap: once a section is taller than 1/amount times
// the viewport, that ratio can never be reached, the IntersectionObserver never
// fires, and the whole section stays stuck at opacity 0. #projects hit exactly
// that on a phone — 10,716px tall against an 844px screen tops out at 0.079,
// under the 0.1 it used to require, so no project ever appeared.
//
// Cinematic entrance: a "camera push" (slightly small and soft → full size and
// sharp) instead of rising from below. Under reduced motion MotionConfig in
// App.jsx drops the transform, leaving a plain fade.
// `relative` puts each section above the pinned hero stage in ZoomScene, so the
// next section slides over the fading hero.
const ease = [0.22, 1, 0.36, 1];

// Normal mode keeps a calm fade-up.
// No blur filter: a section that had not yet registered as in view (after a
// jump link or a half scroll) stayed blurred, and blur on whole sections is heavy.
const PUSH = { initial: { opacity: 0, scale: 0.94 }, show: { opacity: 1, scale: 1 }, transition: { duration: 0.9, ease } };
const CALM = { initial: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0 }, transition: { duration: 0.6, ease: 'easeOut' } };

// Giant faded outline word behind the section heading (decoration only, so
// aria-hidden). Static in normal mode; drifts sideways with scroll in
// cinematic mode. Sized by word length so long words still fit the screen.
function GhostWord({ word, drift }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const x = useTransform(scrollYProgress, [0, 1], ['8%', '-8%']);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -top-4 md:-top-10 flex justify-center select-none"
    >
      <motion.span
        className="ghost-word whitespace-nowrap font-extrabold leading-none tracking-tightest"
        style={{
          fontSize: `clamp(3.5rem, min(16vw, calc(140vw / ${word.length})), 13rem)`,
          ...(drift ? { x } : null),
        }}
      >
        {word}
      </motion.span>
    </div>
  );
}

const Section = ({ id, title, eyebrow, intro, ghost, children }) => {
  const cinematic = useCinematic();
  const reduce = useReducedMotion();
  const m = cinematic ? PUSH : CALM;
  const word = (ghost ?? id ?? '').toUpperCase();
  return (
    <motion.section
      id={id}
      className="relative py-20 md:py-28"
      initial={m.initial}
      whileInView={m.show}
      viewport={{ once: true, amount: 'some' }}
      transition={m.transition}
    >
      <div className="relative mb-12">
        {word && <GhostWord word={word} drift={cinematic && !reduce} />}
        {eyebrow && (
          <p className="relative text-center font-mono text-xs sm:text-sm uppercase tracking-[0.25em] text-accent font-semibold mb-3">
            <span aria-hidden="true">// </span>
            {eyebrow}
          </p>
        )}
        <h2 className="relative text-4xl md:text-6xl font-extrabold tracking-tightest text-center">
          <ScrambleText as="span" className="text-gradient" text={title} />
          <span className="text-accent">.</span>
          <span className="block mx-auto mt-4 h-1 w-16 rounded-full bg-gradient-to-r from-accent to-accent2" aria-hidden="true"></span>
        </h2>
        {intro && (
          <p className="relative mx-auto mt-5 max-w-2xl text-center text-medium-gray leading-relaxed">
            {intro}
          </p>
        )}
      </div>
      {children}
    </motion.section>
  );
};

export default Section;
