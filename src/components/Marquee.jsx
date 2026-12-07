// src/components/Marquee.jsx
// Two crossed, tilted ribbons of skill names sliding in opposite directions
// (idea from awrs.me): one filled with the accent colour, one on the card
// surface with outline type. Decorative (aria-hidden): the Skills section
// lists the same skills as real content. Pauses on hover; stops under reduced
// motion (CSS in index.css). Bigger and faster in cinematic mode.
import React from 'react';
import { SKILLS } from '../constants.jsx';
import useCinematic from '../lib/useCinematic';

const NAMES = Object.values(SKILLS).flat().map((s) => s.name);
const half = Math.ceil(NAMES.length / 2);
const ROWS = [NAMES.slice(0, half), NAMES.slice(half)];

function Ribbon({ names, reverse, filled, big, tilt }) {
  const items = [...names, ...names]; // doubled so the loop is seamless
  return (
    <div
      className={`marquee overflow-hidden py-3 md:py-4 shadow-2xl ${
        filled ? 'bg-accent text-primary' : 'bg-secondary border-y border-line/10'
      }`}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      <div className={`marquee-track flex w-max gap-8 ${reverse ? 'marquee-reverse' : ''}`}>
        {items.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className={`flex items-center gap-8 whitespace-nowrap font-extrabold uppercase tracking-tight ${
              big ? 'text-4xl md:text-6xl' : 'text-3xl md:text-5xl'
            } ${filled ? '' : i % 2 ? 'chapter-outline' : 'text-light-gray'}`}
          >
            {name}
            <span className={`text-2xl ${filled ? 'text-primary/60' : 'text-accent'}`}>✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Marquee() {
  const cinematic = useCinematic();
  return (
    <div
      aria-hidden="true"
      className={`relative ml-[calc(50%-50vw)] w-screen select-none overflow-hidden py-20 md:py-28 ${cinematic ? 'marquee-fast' : ''}`}
    >
      <div className="relative z-10 -mx-[5vw]">
        <Ribbon names={ROWS[0]} filled big={cinematic} tilt={-3} />
      </div>
      <div className="relative -mx-[5vw] -mt-14 md:-mt-20">
        <Ribbon names={ROWS[1]} reverse big={cinematic} tilt={3} />
      </div>
    </div>
  );
}
