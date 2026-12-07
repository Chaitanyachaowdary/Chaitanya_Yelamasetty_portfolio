// src/components/Grain.jsx
// Static film grain over the page, cinematic mode only (CSS in index.css).
import React from 'react';
import useCinematic from '../lib/useCinematic';

export default function Grain() {
  return useCinematic() ? <div className="grain" aria-hidden="true" /> : null;
}
