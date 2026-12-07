// worker/ask.js
// The portfolio's Ask-AI backend.
//
// Why this exists at all: the portfolio is a static site, so a Gemini key placed
// in it would ship inside the JavaScript bundle and be readable by anyone. This
// Worker is the only thing that ever sees the key — the same shape Encludo uses,
// where the widget holds no credentials and calls the backend for every AI call.
//
// Contract:
//   POST  { "question": "..." }  ->  200 { "answer": "..." }
//                                    4xx/5xx { "error": "..." }
//   POST /tts { "text": "..." }  ->  200 audio/mpeg (Deepgram Aura-1 on Workers AI)
//                                    4xx/5xx { "error": "..." }
// For /tts too, any non-200 means "use the visitor's own device voice", so a
// spent daily allowance or a missing AI binding never breaks the chat.
// The front end treats ANY non-200 as "fall back to the local rule-based
// engine", so the assistant never goes dead if this is down or out of quota.
//
// ON THE ORIGIN CHECK: Origin is set by the browser and any scripted client can
// send whatever it likes, so this is NOT authentication. It stops other WEB
// PAGES embedding this endpoint; it does not stop a determined script. The real
// protection against quota abuse is the per-IP rate limit below, and the blast
// radius is bounded anyway — Gemini's free tier does not bill, so the worst case
// is the assistant falling back to the local engine for the rest of the day. A
// shared secret would not help: this is called from public JavaScript, so any
// secret the front end holds is public too.

const MAX_QUESTION = 500;

// ---- Contact form → email (Resend) -----------------------------------------
// Off until the RESEND_API_KEY secret is set (the page then uses its old route).
// Sends the message to CONTACT_TO with the visitor as Reply-To, and a fixed
// thank-you to the visitor. The thank-you never repeats anything the visitor
// typed, so the form cannot be used to send spam to someone else, and it is
// only sent when the Turnstile bot check is switched on and passed.
const LIMITS = { name: 100, email: 254, phone: 30, message: 3000 };
const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]{2,}$/;
const oneLine = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim();

async function sendEmail(env, payload) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    // 'manual', not 'error': Workers reject 'error' before the 2026-11 compat
    // date. A 3xx is then not ok, so it is treated as a failure, never followed.
    redirect: 'manual',
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error(JSON.stringify({ message: 'resend failed', status: res.status, detail: detail.slice(0, 300) }));
  }
  return res.ok;
}

async function handleContact(body, env, cors, humanChecked) {
  if (!env.RESEND_API_KEY || !env.CONTACT_TO || !env.CONTACT_FROM) {
    return json({ error: 'Contact email is not configured.' }, 503, cors);
  }
  const name = oneLine(body?.name);
  const email = oneLine(body?.email);
  const phone = oneLine(body?.phone);
  const message = String(body?.message ?? '').trim();
  if (!name || name.length > LIMITS.name) return json({ error: 'Please enter your name.' }, 400, cors);
  if (email.length > LIMITS.email || !EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email.' }, 400, cors);
  if (phone.length > LIMITS.phone) return json({ error: 'Phone number is too long.' }, 400, cors);
  if (!message || message.length > LIMITS.message) return json({ error: 'Please enter a message (up to 3000 characters).' }, 400, cors);

  // Plain text only: nothing the visitor typed is ever rendered as HTML.
  const ok = await sendEmail(env, {
    from: env.CONTACT_FROM,
    to: [env.CONTACT_TO],
    reply_to: email,
    subject: `Portfolio contact from ${name}`,
    text: `Name: ${name}\nEmail: ${email}${phone ? `\nPhone: ${phone}` : ''}\n\n${message}\n\n(Sent from the contact form on chaitanya.veltore.co.in. Reply to answer them.)`,
  });
  if (!ok) return json({ error: 'Could not send right now.' }, 502, cors);

  if (humanChecked) {
    await sendEmail(env, {
      from: env.CONTACT_FROM,
      to: [email],
      subject: 'Thanks for your message',
      text: 'Hello,\n\nThank you for contacting me through my portfolio. I have received your message and will get back to you.\n\nChaitanya Yelamasetty\nhttps://chaitanya.veltore.co.in\n\n(This is an automatic reply.)',
    });
  }
  return json({ ok: true }, 200, cors);
}

// ---- Bot check (Cloudflare Turnstile) ---------------------------------------
// Off until the TURNSTILE_SECRET secret is set. When on, a visitor proves they
// are human once (an invisible Turnstile check in the page); the worker then
// hands back a pass, signed with the secret and tied to their IP, that is good
// for 30 minutes, so later questions and spoken replies need no new check.
const PASS_TTL_S = 30 * 60;

const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(secret, data) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
}

async function makePass(secret, ip) {
  const exp = Math.floor(Date.now() / 1000) + PASS_TTL_S;
  return `${exp}.${await sign(secret, `${exp}|${ip}`)}`;
}

async function passIsValid(secret, pass, ip) {
  const [expStr, mac] = String(pass).split('.');
  const exp = Number(expStr);
  if (!mac || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const want = await sign(secret, `${exp}|${ip}`);
  if (want.length !== mac.length) return false;
  let diff = 0; // constant-time compare
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ mac.charCodeAt(i);
  return diff === 0;
}

// Returns { ok, pass }: pass is a new pass to hand back, if one was issued.
async function checkHuman(request, env, body, ip) {
  if (!env.TURNSTILE_SECRET) return { ok: true }; // not switched on yet
  const pass = request.headers.get('X-Pass');
  if (pass && (await passIsValid(env.TURNSTILE_SECRET, pass, ip))) return { ok: true };
  const token = typeof body?.ts === 'string' ? body.ts.slice(0, 2048) : '';
  if (!token) return { ok: false };
  try {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET);
    form.append('response', token);
    form.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, redirect: 'manual' });
    if (!res.ok) return { ok: false }; // includes a 3xx: never followed
    const out = await res.json();
    if (!out?.success) return { ok: false };
    return { ok: true, pass: await makePass(env.TURNSTILE_SECRET, ip) };
  } catch (e) {
    console.error(JSON.stringify({ message: 'turnstile verify failed', error: e instanceof Error ? e.message : String(e) }));
    return { ok: false };
  }
}

// Workers AI text model, used when no Gemini key is set. Gemma 4 26B (Google's
// open model): about 2,400 prompt tokens per question here, so roughly 30
// Neurons a question, well inside the free 10,000 Neurons a day.
const WORKERS_AI_MODEL = '@cf/google/gemma-4-26b-a4b-it';

async function askWorkersAi(env, question, cors) {
  if (!env.AI) {
    // Binding missing: the front end falls back to its local engine.
    return json({ error: 'Assistant is not configured yet.' }, 503, cors);
  }
  const model = env.WORKERS_AI_MODEL || WORKERS_AI_MODEL;
  try {
    const data = await env.AI.run(model, {
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: question },
      ],
      temperature: 0.4,
      max_completion_tokens: 400,
      // A fixed-profile lookup; it does not need to reason first.
      chat_template_kwargs: { enable_thinking: false },
    });
    // Chat-completions shape on newer models, { response } on older ones.
    const raw = data?.choices?.[0]?.message?.content ?? data?.response ?? '';
    const answer = String(raw).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    if (!answer) {
      console.error(JSON.stringify({ message: 'workers ai returned no text', model, usage: data?.usage }));
      return json({ error: 'Assistant returned nothing.' }, 502, cors);
    }
    return json({ answer }, 200, cors);
  } catch (e) {
    // Includes the daily free allowance running out.
    console.error(JSON.stringify({ message: 'workers ai failed', model, error: e instanceof Error ? e.message : String(e) }));
    return json({ error: 'Assistant is unavailable.' }, 502, cors);
  }
}

// Text-to-speech. MeloTTS was deprecated on Workers AI (20 Nov 2026), so this
// uses Deepgram Aura-1. Its cost is per input character (about 1,364 Neurons per
// 1,000 characters), so the free 10,000 Neurons a day cover roughly 7,000
// characters: a cap per request keeps one long answer from spending it all.
const TTS_MODEL = '@cf/deepgram/aura-1';
const MAX_TTS = 600;
const TTS_SPEAKERS = new Set(['angus', 'asteria', 'arcas', 'orion', 'orpheus', 'athena', 'luna', 'zeus', 'perseus', 'helios', 'hera', 'stella']);

// Cut at the last sentence end inside the cap, so speech never stops mid-word.
function clipForSpeech(text) {
  const t = text.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  if (t.length <= MAX_TTS) return t;
  const head = t.slice(0, MAX_TTS);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
  return end > 100 ? head.slice(0, end + 1) : head;
}

async function handleTts(body, env, cors) {
  const text = typeof body?.text === 'string' ? clipForSpeech(body.text) : '';
  if (!text) return json({ error: 'Empty text.' }, 400, cors);
  if (!env.AI) {
    // Binding not added yet: the front end uses the device voice.
    return json({ error: 'Voice is not configured.' }, 503, cors);
  }
  const speaker = TTS_SPEAKERS.has(env.TTS_SPEAKER) ? env.TTS_SPEAKER : 'orion';
  try {
    const res = await env.AI.run(TTS_MODEL, { text, speaker, encoding: 'mp3' }, { returnRawResponse: true });
    if (!res.ok) {
      const detail = await res.text();
      // Includes the daily free allowance running out: the device voice takes over.
      console.error(JSON.stringify({ message: 'tts failed', status: res.status, detail: detail.slice(0, 300) }));
      return json({ error: 'Voice is unavailable.' }, 502, cors);
    }
    return new Response(res.body, {
      status: 200,
      headers: { ...cors, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    console.error(JSON.stringify({ message: 'tts threw', error: e instanceof Error ? e.message : String(e) }));
    return json({ error: 'Voice is unavailable.' }, 502, cors);
  }
}

// Everything the model is allowed to know. Kept here rather than fetched so a
// cold start costs nothing and the answers cannot drift with the site.
const PROFILE = `
Chaitanya Yelamasetty — Full Stack & DevOps Engineer, Bengaluru, India.
3 years of experience. Currently at CodeSage India (Feb 2026 – present).
Open to remote, hybrid and onsite roles, full-time or freelance.
Contact: chaitanyachowdary4e3@gmail.com, +91 79938 56293.
GitHub Chaitanyachaowdary, LinkedIn chaitanya-yelamasetty.

WHAT MAKES HIM UNUSUAL: he builds accessibility-first software that blind people
use daily to do their jobs. WCAG 2.2 AA is a build requirement for him, not a
final pass; he tests with NVDA on desktop and TalkBack on Android.

CLIENT & PRODUCT WORK
- Encludo (Purple Aware Technologies): privacy-first web accessibility platform,
  built from scratch. One script tag adds font scaling, contrast modes, a
  dyslexia-friendly font, AI text simplification, voice assistance and
  20-language translation to any site. Under 50 KB gzipped. Monorepo with an
  Express API, React admin dashboard and the embeddable widget. Runs on a
  self-hosted Coolify instance for staging and production, consolidated off
  Railway; DNS on Hostinger. Deploys never fire automatically — a release ships
  only through a CI-gated GitHub Actions workflow or an explicit redeploy.
- GarvSe 2.0 (EnAble India): monitoring, evaluation and learning platform serving
  45 centres across 10 states and 2 union territories. React 19 + TypeScript
  front end, type-safe Node.js + Hono APIs with Drizzle ORM on PostgreSQL 17 in
  Docker on EC2. Real-time updates via PostgreSQL LISTEN/NOTIFY over SSE, S3
  document storage behind access-control middleware, background jobs on BullMQ,
  Redis and pg_cron. Offline-first desktop and Android builds with Tauri,
  including a local mirror and sync queue. He ran the production migration from
  the legacy system — reproducible in one command, executed with zero errors —
  and owns CI and the staging/production deployments.
- How he works, end to end: builds a working proof of concept first (for example a
  voice-line/IVR prototype with a phone simulator and moderation console), writes
  docs (architecture and security guides, handover records, test scenarios), builds,
  tests (Vitest, Playwright, CI gate, NVDA/TalkBack, client UAT), deploys (Docker on
  EC2 or Coolify, staging first, production after a smoke test) and monitors
  (health checks, server status, logs, disk, production performance, security patching).
- Kaamio (personal product, 2026 – present, live at kaamio.veltore.co.in):
  India-first job portal he builds and runs alone. Next.js 15 + React 19
  monorepo, Prisma on Neon Postgres, Auth.js email-OTP sign-in, Cloudflare R2
  uploads, Resend email, 11 languages (next-intl), font/contrast/dyslexia
  modes, Vitest + Playwright, Vercel. Candidates: job search, skill-based
  suggestions, saved jobs, application tracking, AI resume builder, messaging.
  Recruiters: company page, candidate search, screening questions. Source private.
- Blimey 2.0 (EnAble India, Nov 2026 – present): e-learning platform for people
  with visual impairment — a Tauri desktop app (Windows, Mac) for learners and
  course authors, iSpell (spelling course on web, Android, iOS), a NestJS API
  with PostgreSQL and NATS, and a React admin panel. Built by an outside vendor;
  he is part of the EnAble India team taking it over: knowledge-transfer
  sessions, local setup of every app, role-by-role code review, handover record.
  Never say he built Blimey.
- GarvSe 1.0: the live predecessor. Password and email-OTP sign-in, user
  block/unblock with duplicate detection, pagination and search across every
  module, the OpunSeva partner API, sole maintainer of the reports service.

PERSONAL & OPEN SOURCE
EnableU (accessibility-first learning platform, React client + Node and Python
backends, 127 source files, 7 architecture docs); TinyLink (Next.js 15 +
TypeScript URL shortener on PostgreSQL); Tech.Care (React + Recharts clinical
dashboard); CineVerse (React/Vite TMDB streaming SPA); HealthCare+ (React +
Express appointment booking); Kanna (native Kotlin Android AI assistant — wake
word engine, Gemini client, encrypted Room database, MVVM, Jetpack Compose);
plus several live business sites.
ARCHIVE: three practice clones sit in an "Archive" table under Projects, not
the main grid — a WhatsApp clone (React, Socket.io, JSON Server), a Design
Declares clone (pixel-accurate React + Tailwind rebuild) and a ChatGPT clone
(React + Node.js over the OpenAI API). Mention them when asked, but lead with
the production work.

CASE STUDIES (the "Case studies" section of the site, four deep dives)
- GarvSe 2.0: challenge — field officers, many of them blind, record every
  candidate, training batch and job settlement for EnAble India's livelihood
  programme. Constraints: screen reader and keyboard from the first screen;
  keeps working when the connection drops; replaces a live system without
  losing data. Decisions: WCAG 2.2 AA from the first sprint (NVDA, TalkBack);
  offline-first Tauri desktop and Android builds with a local mirror and sync
  queue; LISTEN/NOTIFY over SSE; a migration reproducible in one command.
  Outcomes: 45 centres, 10 states + 2 UTs, 0 errors at migration go-live,
  3 platforms (web, desktop, Android).
- Encludo: challenge — most websites are not usable by people with
  disabilities and retrofitting each is slow and expensive. Constraints: one
  script tag; under 50 KB gzipped with no third-party tracking; survives
  client-side route changes in single-page apps. Decisions: monorepo with three
  deployables (Express API, React admin dashboard, widget); moved from Railway
  to self-hosted Coolify to cut cost and keep data on their own server;
  releases ship only on request after the full CI gate and a smoke test;
  SPA-safe re-binding first proven inside GarvSe 2.0. Outcomes: 1 script tag,
  under 50 KB gzipped, 20 languages, WCAG 2.2 AA target.
- Kaamio: challenge — most Indian job portals work in one language and assume
  good eyesight; it had to serve candidates and recruiters in their own
  language, stay accessible, and run on about ₹2,000–3,000 a year of hosting.
  Decisions: serverless stack (Vercel, Neon Postgres, Cloudflare R2) after the
  free VPS route had no capacity; email OTP through Resend, phone OTP behind a
  flag; next-intl for 11 languages from the start with a completeness check;
  monorepo with shared database and type packages. Outcomes: 11 languages,
  built and run by one person, live on kaamio.veltore.co.in.
- EnableU: challenge — most e-learning platforms hide accessibility in a
  settings page. Constraints: reading aids, contrast modes and keyboard paths
  always available; full auth, quizzes, progress and an admin area. Decisions:
  always-on accessibility layer (dyslexia-friendly type, reading guide,
  AA-contrast themes, reduced motion); two backends split by concern (Node for
  quiz, progress and leaderboard; Python for auth, admin and gamification);
  seven architecture and security guides. Outcomes: 127 source files, 2
  backends, 7 architecture guides. He designed and built the whole platform.

THIS SITE: built by Chaitanya with React 19, Vite, Tailwind CSS, framer-motion
and Lenis smooth scrolling, with no extra animation library. A switch in the
header toggles Normal mode (the calm default) and Cinematic mode (a film intro,
a pinned hero zoom, giant chapter words, a sideways project gallery and a
status strip). Also: light and dark themes, six accent palettes, a liquid-ink
cursor effect written in WebGL, a ⌘K command palette, a "How I Work" section
(POC → docs → build → test → ship → monitor) and four case studies.
Reduced-motion preferences are respected (effects switch off).
On the site: 14 shipped projects (archived clones and Blimey not counted),
48 technologies and 3 certifications.

STACK: React 19, TypeScript, Next.js, Vite, TanStack Router, shadcn/ui, Tailwind.
Node.js, Hono, NestJS, Express, Zod, Auth.js, NATS, SSE, BullMQ. PostgreSQL,
Prisma, Drizzle ORM, Redis, MySQL, MongoDB. AWS (EC2, S3), Vercel, Cloudflare
(R2), Coolify, Railway, Docker,
Nginx, GitHub Actions CI/CD, Tauri. Vitest, Playwright, NVDA and TalkBack
testing. Java, Spring Boot, Python.
`.trim();

const SYSTEM = `You are the assistant on Chaitanya Yelamasetty's portfolio site.
Answer questions about him for recruiters and hiring managers.

Rules:
- Use ONLY the profile below. If it does not contain the answer, say you do not
  have that detail and suggest they email him. Never invent projects, employers,
  dates, numbers or technologies.
- Be brief: two or three sentences unless asked for detail. No bullet lists
  unless the question asks for a list.
- Write in third person about Chaitanya, in plain British English.
- Do not discuss salary specifics; say compensation is best discussed directly.
- If asked something unrelated to Chaitanya, redirect to his work.

PROFILE:
${PROFILE}`;

function corsHeaders(origin, allowed) {
  const ok = allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0] || '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Pass',
    'Access-Control-Expose-Headers': 'X-Pass',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    let cors = corsHeaders(origin, allowed);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'POST') {
      return json({ error: 'Use POST.' }, 405, cors);
    }
    // Fail CLOSED. The previous form was `allowed.length && !allowed.includes(...)`,
    // which let every origin through whenever ALLOWED_ORIGIN was unset or empty —
    // a misconfiguration silently removed the gate instead of tripping it.
    if (!allowed.length) {
      console.error(JSON.stringify({ message: 'ALLOWED_ORIGIN is not configured' }));
      return json({ error: 'Not configured.' }, 500, cors);
    }
    if (!allowed.includes(origin)) {
      return json({ error: 'Origin not allowed.' }, 403, cors);
    }

    // Rate limit per visitor IP, so one person cannot drain the daily quota.
    //
    // Required, not optional: skipping the limiter when the binding is missing
    // meant a redeploy that dropped it would quietly remove all throttling.
    if (!env.RATE_LIMITER || !env.RATE_LIMITER_ALL) {
      console.error(JSON.stringify({ message: 'RATE_LIMITER or RATE_LIMITER_ALL binding is missing' }));
      return json({ error: 'Not configured.' }, 500, cors);
    }
    // Cloudflare always sets this on real traffic. Its absence means the request
    // did not arrive the normal way, so refuse rather than bucket every such
    // caller under one shared 'unknown' key that they could all hide behind.
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip) {
      return json({ error: 'Cannot identify caller.' }, 400, cors);
    }
    // Bodies are tiny by contract ({ question } or { text }, a few hundred
    // characters). Refuse big or non-JSON bodies before reading them.
    const len = Number(request.headers.get('Content-Length') || 0);
    const isContact = new URL(request.url).pathname.endsWith('/contact');
    const maxBody = isContact ? 8192 : 4096; // a contact message can be up to 3000 characters
    if (len > maxBody) return json({ error: 'Request is too large.' }, 413, cors);
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) {
      return json({ error: 'Expected JSON.' }, 415, cors);
    }

    // A spoken reply costs about 13x an answer in Workers AI units, so it
    // counts as 5 against the limits: at most 4 a minute per visitor.
    const isTts = new URL(request.url).pathname.endsWith('/tts');
    // A contact message sends up to two emails: 10 units, so at most 2 a minute.
    // 1 unit is charged now (also covers bot-check attempts); the rest only
    // after the bot check passes, so a visitor's 401 + retry is not charged twice.
    const delta = isContact ? 10 : isTts ? 5 : 1;
    const slowDown = () => json({ error: 'Too many questions, please slow down.' }, 429, cors);
    if (!(await env.RATE_LIMITER.limit({ key: ip, delta: 1 })).success) return slowDown();

    // Read as text and measure it: a chunked request has no Content-Length,
    // so the header check above alone is not enough.
    let body;
    try {
      const raw = await request.text();
      if (raw.length > maxBody) return json({ error: 'Request is too large.' }, 413, cors);
      body = JSON.parse(raw);
    } catch {
      return json({ error: 'Expected JSON.' }, 400, cors);
    }

    // Bot check (only once TURNSTILE_SECRET is set). 401 tells the page to run
    // the Turnstile check and send its token; the page falls back meanwhile.
    const human = await checkHuman(request, env, body, ip);
    if (!human.ok) return json({ error: 'Please verify you are human.', needTurnstile: true }, 401, cors);
    if (human.pass) cors = { ...cors, 'X-Pass': human.pass };
    if (delta > 1 && !(await env.RATE_LIMITER.limit({ key: ip, delta: delta - 1 })).success) return slowDown();

    // Ceiling for all visitors together (per Cloudflare location), so a bot
    // rotating IP addresses cannot drain the day's free AI allowance in minutes.
    // Counted after the bot check, so requests that fail it do not use it up.
    const all = await env.RATE_LIMITER_ALL.limit({ key: 'all', delta });
    if (!all.success) {
      return json({ error: 'The assistant is busy, please try again shortly.' }, 429, cors);
    }

    // Spoken replies share the origin check, rate limits and bot check above.
    if (isContact) {
      return handleContact(body, env, cors, Boolean(env.TURNSTILE_SECRET));
    }
    if (isTts) {
      return handleTts(body, env, cors);
    }

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) return json({ error: 'Empty question.' }, 400, cors);
    if (question.length > MAX_QUESTION) {
      return json({ error: 'Question is too long.' }, 400, cors);
    }

    // No Gemini key: answer with Cloudflare Workers AI instead (no key needed,
    // free daily allowance). Gemini is used only if GEMINI_API_KEY is set.
    if (!env.GEMINI_API_KEY) {
      return askWorkersAi(env, question, cors);
    }

    const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    // One retry on a transient upstream failure. Gemini's free tier returns 503
    // "experiencing high demand" and 429 under load; both clear in well under a
    // second, and without this a visitor sees the fallback answer for what is
    // really a blip. Only these two codes retry — a 400 is our bug and retrying
    // it just doubles the latency before the same error.
    const callGemini = async () =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: question }] }],
          generationConfig: {
            temperature: 0.4,
            // Headroom, because thinking tokens are billed against this budget.
            maxOutputTokens: 1200,
            // Flash models from 2.5 onward think by default, and those tokens
            // count towards maxOutputTokens — at 400 the budget was spent before
            // any prose was emitted, which truncated answers mid-sentence and
            // returned nothing at all for longer questions. This is a two-line
            // lookup over a fixed profile; it does not need to deliberate.
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      });

    try {
      let res = await callGemini();
      if (res.status === 503 || res.status === 429) {
        await new Promise((r) => setTimeout(r, 600));
        res = await callGemini();
      }

      if (!res.ok) {
        const detail = await res.text();
        console.error(
          JSON.stringify({ message: 'gemini request failed', model, status: res.status, detail: detail.slice(0, 300) })
        );
        // Gemini busy or out of quota: answer with Workers AI instead.
        return askWorkersAi(env, question, cors);
      }

      const data = await res.json();
      const answer = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();

      if (!answer) {
        console.error(
          JSON.stringify({
            message: 'gemini returned no text',
            finishReason: data?.candidates?.[0]?.finishReason,
            usage: data?.usageMetadata,
          })
        );
        return askWorkersAi(env, question, cors);
      }
      return json({ answer }, 200, cors);
    } catch (e) {
      console.error(
        JSON.stringify({ message: 'ask handler threw', error: e instanceof Error ? e.message : String(e) })
      );
      return askWorkersAi(env, question, cors);
    }
  },
};
