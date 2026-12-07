// src/components/PalettePicker.jsx
// Header button that opens a small panel of accent colours. The choices are a
// native radio group (arrow keys, one tab stop, announced as "x of 5").
// Esc or a click outside closes it and returns focus to the button.
import React, { useEffect, useId, useRef, useState } from 'react';
import useAccent, { PALETTES, setAccent } from '../lib/useAccent';

export default function PalettePicker({ className = '' }) {
  const accent = useAccent();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    // Move focus to the checked swatch so arrow keys work at once.
    wrapRef.current?.querySelector('input:checked')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const current = PALETTES.find((p) => p.id === accent) ?? PALETTES[0];

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        title="Change accent colour"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line/15 text-medium-gray hover:border-accent/50 hover:text-accent transition-colors"
      >
        <span className="sr-only">Accent colour: {current.label}</span>
        <span
          aria-hidden="true"
          className="h-5 w-5 rounded-full ring-2 ring-line/20"
          style={{ background: `conic-gradient(${PALETTES.map((p) => p.swatch).join(', ')}, ${PALETTES[0].swatch})` }}
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="max-sm:fixed max-sm:inset-x-4 max-sm:top-20 max-sm:w-auto sm:absolute sm:right-0 sm:top-full sm:w-56 z-50 mt-2 rounded-2xl border border-line/15 bg-secondary p-3 shadow-2xl"
        >
          <fieldset>
            <legend className="px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-medium-gray">
              Accent colour
            </legend>
            <div className="space-y-1">
              {PALETTES.map((p) => (
                <label
                  key={p.id}
                  className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-2 text-sm font-medium text-light-gray hover:bg-elevated/[0.06] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
                >
                  <input
                    type="radio"
                    name="accent"
                    value={p.id}
                    checked={accent === p.id}
                    onChange={(e) => setAccent(p.id, e.nativeEvent)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`h-6 w-6 rounded-full ${accent === p.id ? 'ring-2 ring-offset-2 ring-offset-secondary ring-light-gray' : ''}`}
                    style={{ background: p.swatch }}
                  />
                  {p.label}
                  {accent === p.id && <span className="ml-auto text-accent" aria-hidden="true">✓</span>}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
}
