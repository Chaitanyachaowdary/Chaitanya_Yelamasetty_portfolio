// src/components/CinematicToggle.jsx
// Header switch between Normal and Cinematic mode (see src/lib/useCinematic.js).
// A real <button> with aria-pressed, styled like ThemeToggle, with a visible
// label so the feature is discoverable.
import React from 'react';
import useCinematic, { setCinematic } from '../lib/useCinematic';

// compact: icon only (phone header). wide: icon only, with the word shown from
// 2xl, so the desktop header fits at 1280 px.
export default function CinematicToggle({ className = '', compact = false, wide = false }) {
  const on = useCinematic();
  return (
    <button
      type="button"
      onClick={() => setCinematic(!on)}
      aria-pressed={on}
      title={on ? 'Switch to normal mode' : 'Switch to cinematic mode'}
      className={`inline-flex h-11 items-center gap-2 rounded-full border text-sm ${compact ? 'w-11 justify-center' : wide ? 'w-11 justify-center 2xl:w-auto 2xl:px-3' : 'px-3'} font-semibold transition-colors ${
        on
          ? 'border-accent/60 bg-accent/10 text-accent'
          : 'border-line/15 text-medium-gray hover:border-accent/50 hover:text-accent'
      } ${className}`}
    >
      {/* film-strip icon */}
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 4v16M17 4v16M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4" />
      </svg>
      {/* compact (phone header): label kept for screen readers only */}
      <span className={compact ? 'sr-only' : wide ? 'sr-only 2xl:not-sr-only' : ''}>Cinematic</span>
    </button>
  );
}
