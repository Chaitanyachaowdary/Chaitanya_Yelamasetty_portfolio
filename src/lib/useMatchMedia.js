// src/lib/useMatchMedia.js
// Live media-query match, shared by the pinned cinematic scenes.
import { useEffect, useState } from 'react';

// Pinned scenes only run on screens large enough to show their whole content.
export const PIN_QUERY = '(min-width: 1024px) and (min-height: 800px)';

export default function useMatchMedia(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
