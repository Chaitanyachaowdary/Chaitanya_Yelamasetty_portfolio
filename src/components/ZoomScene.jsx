// src/components/ZoomScene.jsx
// Cinematic "camera push" out of the hero. The hero is pinned on a sticky
// stage while the page scrolls; it grows and fades as if the camera is
// moving through it, and the next section slides in over it.
//
// Accessibility and safety:
//   - Only on large screens tall enough to show the whole hero (the stage must
//     never clip content), and never under reduced motion. Otherwise the hero
//     renders as a plain section.
//   - The text stays real HTML. Once the hero has faded out it is made `inert`,
//     so Tab cannot land on links nobody can see; scrolling back restores it.
//   - Only transform and opacity are animated (no blur: it made the hero hard to read mid-scroll).
import React, { useEffect, useRef, useState } from 'react';
import useMatchMedia, { PIN_QUERY } from '../lib/useMatchMedia';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import useCinematic from '../lib/useCinematic';

function PinnedStage({ children }) {
  const wrapRef = useRef(null);
  const stageRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: wrapRef, offset: ['start start', 'end end'] });

  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.4]);
  const opacity = useTransform(scrollYProgress, [0.2, 0.75], [1, 0]);

  // A sticky stage taller than the window would hide the hero's lower cards for
  // the whole pin, so pin only while the hero fits on screen.
  const [fits, setFits] = useState(true);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const check = () => setFits(stage.offsetHeight <= window.innerHeight);
    const ro = new ResizeObserver(check);
    ro.observe(stage);
    window.addEventListener('resize', check);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const stage = stageRef.current;
    if (!stage) return;
    const hidden = fits && p > 0.78;
    if (stage.inert !== hidden) stage.inert = hidden;
  });

  // The wrapper is always rendered so useScroll keeps a live target; only its
  // height and the stage's styles change between pinned and plain modes.
  // Pinned: 170svh tall, so 70svh of scroll drives the push. The negative
  // bottom margin lets the next section slide in while the hero still fades.
  return (
    <div ref={wrapRef} className={fits ? 'relative h-[170svh] -mb-[25svh]' : 'relative'}>
      <motion.div
        ref={stageRef}
        className={fits ? 'sticky top-0 origin-center will-change-transform' : ''}
        style={fits ? { scale, opacity } : { scale: 1, opacity: 1 }}
      >
        {children}
      </motion.div>
    </div>
  );
}

export default function ZoomScene({ children }) {
  const reduce = useReducedMotion();
  const cinematic = useCinematic();
  const canPin = useMatchMedia(PIN_QUERY);
  if (!cinematic || reduce || !canPin) return children;
  return <PinnedStage>{children}</PinnedStage>;
}
