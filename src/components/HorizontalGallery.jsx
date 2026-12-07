// src/components/HorizontalGallery.jsx
// Cinematic mode only: the project row is pinned while the page scrolls, and
// the cards slide sideways (vertical scroll distance = horizontal distance),
// with a thin progress bar underneath.
//
// Accessibility: cards stay real links and buttons in normal DOM order. When
// keyboard focus lands on a card that is off-screen, the page scrolls to the
// point where that card is in view. Projects.jsx renders the plain grid
// instead under reduced motion, in normal mode and on small screens.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import ProjectCard from './ProjectCard';

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

export default function HorizontalGallery({ items, heading, blurb, headingId, onOpen }) {
  const wrapRef = useRef(null);
  const trackRef = useRef(null);
  const [shift, setShift] = useState(0);

  // How far the track must move so its last card ends at the right edge.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    const measure = () => setShift(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const { scrollYProgress } = useScroll({ target: wrapRef, offset: ['start start', 'end end'] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -shift]);

  // Keyboard: bring a focused off-screen card into view by scrolling the page.
  const onFocus = useCallback(
    (e) => {
      const item = e.target.closest('[data-gallery-item]');
      const wrap = wrapRef.current;
      const track = trackRef.current;
      if (!item || !wrap || !track || shift === 0) return;
      const r = item.getBoundingClientRect();
      if (r.left >= 0 && r.right <= window.innerWidth) return;
      const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
      const targetX = Math.min(Math.max(item.offsetLeft - pad, 0), shift);
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const y = top + (targetX / shift) * (wrap.offsetHeight - window.innerHeight);
      if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true });
      else window.scrollTo({ top: y, behavior: 'instant' });
    },
    [shift],
  );

  return (
    <div
      ref={wrapRef}
      className="relative ml-[calc(50%-50vw)] w-screen mb-14"
      style={{ height: `calc(100vh + ${shift}px)` }}
      role="group"
      aria-labelledby={headingId}
    >
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
        <div className="mx-auto mb-8 w-full max-w-7xl px-6 md:px-12">
          <h3 id={headingId} className="text-sm uppercase tracking-[0.2em] text-accent font-bold">
            {heading} <span className="text-medium-gray">({items.length})</span>
          </h3>
          <p className="text-medium-gray text-sm mt-1">{blurb}</p>
        </div>

        <motion.div
          ref={trackRef}
          onFocusCapture={onFocus}
          className="flex w-max gap-8 px-6 md:px-12 xl:px-[max(3rem,calc(50vw-40rem))]"
          style={{ x }}
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 'some' }}
        >
          {items.map((project, i) => (
            <div key={project.title} data-gallery-item className="w-[30rem] shrink-0">
              <ProjectCard project={project} headingLevel="h4" index={i + 1} onOpen={() => onOpen(project)} />
            </div>
          ))}
        </motion.div>

        {/* Scroll progress through the row. Decorative. */}
        <div aria-hidden="true" className="mx-auto mt-8 h-0.5 w-full max-w-7xl px-6 md:px-12">
          <div className="h-full w-full overflow-hidden rounded-full bg-line/10">
            <motion.div className="h-full origin-left bg-gradient-to-r from-accent to-accent2" style={{ scaleX: scrollYProgress }} />
          </div>
        </div>
      </div>
    </div>
  );
}
