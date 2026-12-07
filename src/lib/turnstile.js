// src/lib/turnstile.js
// Cloudflare Turnstile bot check for calls to the AI worker. Off until
// VITE_TURNSTILE_SITE_KEY is set at build time (and TURNSTILE_SECRET on the worker).
//
// The check is lazy: the script loads only when the worker answers 401 "please
// verify". Turnstile then runs invisibly ("interaction-only": a visible box
// appears only if Cloudflare is unsure), the token is sent once, and the worker
// returns a 30-minute pass (X-Pass header) that later calls reuse.

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let pass = null;
let loading = null;
let inFlight = null; // one challenge at a time, shared by parallel calls
let failedAt = 0; // after a failed check (for example a blocker), skip it for 5 min
const RETRY_AFTER_MS = 5 * 60 * 1000;

function load() {
  if (window.turnstile) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loading = null; reject(new Error('turnstile script failed')); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

async function getToken() {
  await load();
  const box = document.createElement('div');
  // Inside the chat dialog (aria-modal makes the rest of the page inert) and
  // above it, labelled, in case Cloudflare asks for a click.
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Security check');
  box.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:10001;';
  (document.querySelector('[role="dialog"][aria-modal="true"]') || document.body).appendChild(box);
  let id;
  try {
    return await new Promise((resolve) => {
      // 20 s for the invisible check; 60 s once a visible check asks for a
      // click, so a slower user is not timed out (WCAG 2.2.1).
      let timer = setTimeout(() => resolve(null), 20000);
      id = window.turnstile.render(box, {
        sitekey: SITE_KEY,
        appearance: 'interaction-only',
        callback: (token) => { clearTimeout(timer); resolve(token); },
        'error-callback': () => { clearTimeout(timer); resolve(null); },
        'expired-callback': () => { clearTimeout(timer); resolve(null); },
        'before-interactive-callback': () => {
          clearTimeout(timer);
          timer = setTimeout(() => resolve(null), 60000);
          box.querySelector('iframe')?.focus();
        },
      });
    });
  } finally {
    try { if (id !== undefined) window.turnstile.remove(id); } catch { /* already gone */ }
    box.remove();
  }
}

// POST JSON to the worker with the bot check handled. Returns the Response.
// timeoutMs applies to each request on its own, so time spent on the bot
// check in between never cuts off the retry.
export async function workerFetch(url, payload, timeoutMs = 30000) {
  const send = (extra) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(pass ? { 'X-Pass': pass } : {}) },
      body: JSON.stringify({ ...payload, ...extra }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  let res = await send({});
  if (res.status === 401 && SITE_KEY && Date.now() - failedAt > RETRY_AFTER_MS) {
    pass = null;
    if (!inFlight) inFlight = getToken().catch(() => null).finally(() => { inFlight = null; });
    const ts = await inFlight;
    if (ts) res = await send({ ts });
    else failedAt = Date.now();
  }
  const next = res.headers.get('X-Pass');
  if (next) pass = next;
  return res;
}
