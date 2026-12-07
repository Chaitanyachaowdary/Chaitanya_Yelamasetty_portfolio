// src/components/HudStrip.jsx
// Cinematic mode only, large screens: a small fixed status strip at the
// bottom centre (the corners hold the WhatsApp, Ask me and back-to-top buttons), like a camera HUD. Shows Chaitanya's local time (IST),
// how fast this page loaded (Largest Contentful Paint, from the browser's own
// Performance API) and the current mode.
//
// Decorative chrome, so aria-hidden: the same facts are not needed to use the
// site. It never animates, takes no pointer events and updates once a minute.
import React, { useEffect, useState } from 'react';
import useCinematic from '../lib/useCinematic';
import useMatchMedia from '../lib/useMatchMedia';

const fmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function useIstClock() {
  const [now, setNow] = useState(() => fmt.format(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(fmt.format(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function useLcp() {
  const [lcp, setLcp] = useState(null);
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return undefined;
    let po;
    try {
      po = new PerformanceObserver((list) => {
        const last = list.getEntries().at(-1);
        if (last) setLcp(last.startTime);
      });
      po.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      return undefined; // browser without LCP support: the field is just hidden
    }
    return () => po.disconnect();
  }, []);
  return lcp;
}

function Strip() {
  const time = useIstClock();
  const lcp = useLcp();
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full border border-line/15 bg-secondary/70 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-medium-gray backdrop-blur-md"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
      <span>IST {time}</span>
      {lcp != null && (
        <>
          <span className="text-line/40">/</span>
          <span>LCP {(lcp / 1000).toFixed(2)}s</span>
        </>
      )}
      <span className="text-line/40">/</span>
      <span className="text-accent">Cinematic</span>
    </div>
  );
}

export default function HudStrip() {
  const cinematic = useCinematic();
  const large = useMatchMedia('(min-width: 1024px)');
  return cinematic && large ? <Strip /> : null;
}
