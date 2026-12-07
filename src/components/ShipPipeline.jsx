// src/components/ShipPipeline.jsx
// "How I work": the whole cycle from proof of concept to monitoring, as a row
// of steps that light up one after another when the band scrolls into view
// (idea from ferhatsn.fr and ayushdoesdev.in). Every step is real work from
// his projects (GarvSe 2.0, Encludo, EnableU, Blimey handover, TinyLink, a
// voice-line POC). The POC client is not named until he approves it.
//
// Accessibility: a real ordered list; the connecting line and the moving dot
// are decoration. It plays once (no loop), and under reduced motion every
// step is lit from the start.
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import Section from './Section';
import useCinematic from '../lib/useCinematic';

const STEPS = [
  { tag: 'POC', title: 'Prove', text: 'A working proof of concept first, such as a voice-line prototype with a phone simulator and a moderation console, so the idea is tested before the full build.' },
  { tag: 'docs', title: 'Write', text: 'Architecture and security guides, handover records and test scenarios, written while the work happens.' },
  { tag: 'build', title: 'Build', text: 'React, Node.js and PostgreSQL, with accessibility built in from the first sprint.' },
  { tag: 'test', title: 'Test', text: 'Vitest and Playwright in a GitHub Actions CI gate, NVDA and TalkBack checks, then client UAT.' },
  { tag: 'deploy', title: 'Ship', text: 'Docker on EC2 or Coolify, signed Android and desktop builds. Staging first; production only after a smoke test.' },
  { tag: 'monitor', title: 'Watch', text: 'Health-check endpoints, server status, logs and disk checks, fixing slow spots in production, and regular security patching.' },
];

const STEP_DELAY = 0.35;

export default function ShipPipeline() {
  const reduce = useReducedMotion();
  const cinematic = useCinematic();
  const play = !reduce;

  return (
    <Section
      id="how-i-ship"
      title="How I Work"
      eyebrow="From idea to production"
      ghost="DEPLOY"
      intro="I own the whole cycle, not one slice of it: from the first proof of concept to a release I keep watching in production."
    >
      <motion.div
        className="relative"
        initial="off"
        whileInView="on"
        viewport={{ once: true, amount: 'some' }} // 0.4 never fired when the list is taller than the screen (400% zoom)
      >
        {/* Connecting line (desktop): draws from left to right. Decorative. */}
        <div aria-hidden="true" className="absolute left-[4%] right-[10%] top-[38px] hidden h-0.5 bg-line/10 lg:block">
          <motion.div
            className="h-full origin-left bg-gradient-to-r from-accent to-accent2"
            variants={{ off: { scaleX: play ? 0 : 1 }, on: { scaleX: 1 } }}
            transition={{ duration: STEPS.length * STEP_DELAY, ease: 'linear' }}
          />
          {cinematic && play && (
            <motion.span
              className="absolute -top-1.5 h-3.5 w-3.5 rounded-full bg-accent shadow-[0_0_18px_rgb(var(--c-accent)/0.9)]"
              variants={{ off: { left: '0%', opacity: 0 }, on: { left: '100%', opacity: [0, 1, 1, 0] } }}
              transition={{ duration: STEPS.length * STEP_DELAY, ease: 'linear' }}
            />
          )}
        </div>

        <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.tag}
              className="card slice-corner p-5"
              variants={{
                off: play ? { opacity: 0.35, y: 12 } : { opacity: 1 },
                on: { opacity: 1, y: 0 },
              }}
              transition={{ delay: i * STEP_DELAY, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <motion.span
                aria-hidden="true"
                className="mb-4 flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-xs font-bold"
                variants={{
                  off: play ? { borderColor: 'rgb(var(--c-line) / 0.2)', color: 'rgb(var(--c-muted))' } : {},
                  on: { borderColor: 'rgb(var(--c-accent))', color: 'rgb(var(--c-accent))' },
                }}
                transition={{ delay: i * STEP_DELAY, duration: 0.3 }}
              >
                {String(i + 1).padStart(2, '0')}
              </motion.span>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{s.tag}</p>
              <h3 className="mt-1 text-lg font-bold text-light-gray">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-medium-gray">{s.text}</p>
            </motion.li>
          ))}
        </ol>
      </motion.div>
    </Section>
  );
}
