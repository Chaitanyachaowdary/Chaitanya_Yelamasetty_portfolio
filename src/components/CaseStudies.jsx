// src/components/CaseStudies.jsx
// Three deep case studies: challenge, constraints, decisions and results.
// Content comes from CASE_STUDIES in constants.jsx, matched to PROJECTS for the
// image and links. In cinematic mode each cover zooms out slowly as it
// scrolls into view; under reduced motion it stays still.
import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import Section from './Section';
import { CASE_STUDIES, PROJECTS } from '../constants.jsx';
import useCinematic from '../lib/useCinematic';
import CountUp from './CountUp';
import useMatchMedia, { PIN_QUERY } from '../lib/useMatchMedia';

const List = ({ items }) => (
  <ul className="space-y-2">
    {items.map((item) => (
      <li key={item} className="flex gap-3 text-medium-gray leading-relaxed">
        <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/80" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

function Cover({ src, zoom, wipe }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1.18, 1]);
  return (
    // The in-view trigger sits on the frame, not the image.
    <motion.div
      ref={ref}
      className="relative overflow-hidden rounded-2xl aspect-[2/1] border border-line/10"
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
    >
      <motion.img
        src={src}
        alt=""
        width="1200"
        height="600"
        loading="lazy"
        className="h-full w-full object-cover object-top"
        style={zoom ? { scale } : undefined}
      />
      {/* Wipe: a panel slides up off the image (the image itself is never
          clipped, so lazy loading always sees it). */}
      {wipe && (
        <motion.div
          aria-hidden="true"
          className="absolute inset-0 origin-top bg-secondary"
          variants={{ hidden: { scaleY: 1 }, show: { scaleY: 0 } }}
          transition={{ duration: 1.1, ease: [0.76, 0, 0.24, 1] }}
        />
      )}
    </motion.div>
  );
}

function CaseStudy({ study, n, total }) {
  const cinematic = useCinematic();
  const reduce = useReducedMotion();
  const project = PROJECTS.find((p) => p.title === study.project);
  if (!project) return null;
  const src = /^https?:/i.test(project.imageUrl)
    ? project.imageUrl
    : `${import.meta.env.BASE_URL}${project.imageUrl}`;
  const headingId = `case-${study.id}`;
  const num = String(n).padStart(2, '0');

  return (
    <article
      aria-labelledby={headingId}
      className="card slice-corner p-6 md:p-10 grid gap-10 lg:grid-cols-12"
    >
      <div className="lg:col-span-5 space-y-6">
        <Cover src={src} zoom={cinematic && !reduce} wipe={!reduce} />
        <dl className="grid grid-cols-2 gap-3">
          {study.outcomes.map(({ value, label }) => (
            // dt must come first in the markup; flex-col-reverse shows the number on top.
            <div key={label} className="flex flex-col-reverse rounded-xl border border-line/15 bg-primary/40 px-4 py-3">
              <dt className="text-xs uppercase tracking-wider text-medium-gray mt-1">{label}</dt>
              <dd className="text-2xl md:text-3xl font-extrabold text-accent tabular-nums">
                {/^\d+$/.test(value) && Number(value) > 0 ? <CountUp end={Number(value)} /> : value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="lg:col-span-7">
        {/* Chapter label (idea from aradhyapavan.github.io). */}
        <p className="font-mono text-sm uppercase tracking-[0.2em] text-medium-gray">
          <span className="text-3xl font-extrabold tracking-tight text-accent align-middle">{num}</span>
          <span className="align-middle"> / {String(total).padStart(2, '0')} · Case study · </span>
          <span className="align-middle text-light-gray">{project.title.split(' — ')[0]}</span>
        </p>
        <h3 id={headingId} className="mt-3 text-2xl md:text-4xl font-extrabold leading-tight tracking-tightest text-light-gray">
          {study.headline}
        </h3>
        <p className="mt-4 text-medium-gray leading-relaxed">
          <span className="font-semibold text-light-gray">My role: </span>
          {study.role}
        </p>

        <h4 className="mt-8 text-sm uppercase tracking-wider text-accent font-bold mb-2">The challenge</h4>
        <p className="text-medium-gray leading-relaxed">{study.challenge}</p>

        <h4 className="mt-6 text-sm uppercase tracking-wider text-accent font-bold mb-2">Constraints</h4>
        <List items={study.constraints} />

        <h4 className="mt-6 text-sm uppercase tracking-wider text-accent font-bold mb-2">What I decided</h4>
        <List items={study.decisions} />

        {(project.liveUrl || project.repoUrl) && (
          <div className="mt-8 flex flex-wrap gap-3">
            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 px-5 rounded-full bg-accent text-primary font-semibold hover:bg-accent-hover transition-colors"
              >
                {project.liveLabel || 'Visit live site'}
                <span className="sr-only"> for {project.title.split(' — ')[0]} (opens in a new tab)</span>
              </a>
            )}
            {project.repoUrl && (
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 px-5 rounded-full border border-line/20 text-light-gray font-semibold hover:border-accent hover:text-accent transition-colors"
              >
                Source code
                <span className="sr-only"> for {project.title.split(' — ')[0]} (opens in a new tab)</span>
              </a>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

// Cinematic mode (large screens, cards short enough to fit): the case studies
// stack like a deck. Each card sticks below the header and the earlier ones
// shrink back as the next slides over them (idea from bhaveshgudlani.me).
// Otherwise they are a plain list.
function Stack({ children, count }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  return (
    <div ref={ref}>
      {React.Children.map(children, (child, i) => (
        <StackItem i={i} count={count} progress={scrollYProgress}>{child}</StackItem>
      ))}
    </div>
  );
}

function StackItem({ i, count, progress, children }) {
  const target = 1 - (count - 1 - i) * 0.05;
  const scale = useTransform(progress, [i / count, 1], [1, target]);
  return (
    <div className="sticky flex h-screen items-start pt-24" style={{ top: 0 }}>
      {/* Solid backing: the glass cards would otherwise show the card beneath. */}
      <motion.div className="w-full origin-top rounded-[1.25rem] bg-secondary shadow-2xl" style={{ scale, marginTop: `${i * 1.5}rem` }}>
        {children}
      </motion.div>
    </div>
  );
}

export default function CaseStudies() {
  const reduce = useReducedMotion();
  const cinematic = useCinematic();
  const canPin = useMatchMedia(PIN_QUERY);
  const listRef = useRef(null);
  const [fits, setFits] = useState(false);

  // Stacking needs every card to fit on screen below the header.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;
    const check = () => {
      const cards = el.querySelectorAll('article');
      const tallest = Math.max(0, ...Array.from(cards, (c) => c.offsetHeight));
      setFits(tallest > 0 && tallest + 150 <= window.innerHeight);
    };
    check();
    const ro = new ResizeObserver(check);
    el.querySelectorAll('article').forEach((c) => ro.observe(c));
    window.addEventListener('resize', check);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);

  const stack = cinematic && !reduce && canPin && fits;
  const cards = CASE_STUDIES.map((study, i) => (
    <CaseStudy key={study.id} study={study} n={i + 1} total={CASE_STUDIES.length} />
  ));

  return (
    <Section
      id="case-studies"
      title="Case Studies"
      eyebrow="In depth"
      ghost="CASES"
      intro="Three projects from problem to result: what made them hard, what I decided, and what happened."
    >
      <div ref={listRef}>
        {stack ? <Stack count={cards.length}>{cards}</Stack> : <div className="space-y-12">{cards}</div>}
      </div>
    </Section>
  );
}
