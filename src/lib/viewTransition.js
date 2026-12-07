// src/lib/viewTransition.js
// Runs a DOM change (theme or colour switch) inside a View Transition, so the
// new look spreads out in a circle from where the visitor clicked. Falls back
// to an instant change when the API is missing or reduced motion is on.
export default function withViewTransition(change, event) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) {
    change();
    return;
  }
  // Keyboard clicks have no pointer position: start from the screen centre.
  const x = event?.clientX || window.innerWidth / 2;
  const y = event?.clientY || window.innerHeight / 2;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const t = document.startViewTransition(change);
  t.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
}
