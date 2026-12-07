# Ask-AI backend

A single Cloudflare Worker that answers questions about Chaitanya on the
portfolio's Ask-AI panel.

## Why it exists

The portfolio is a static site. A Gemini key placed in it would ship inside the
JavaScript bundle and be readable by anyone who opens DevTools. This Worker is
the only thing that ever sees the key — the same shape Encludo uses, where the
widget holds no credentials and calls the backend for every AI call.

## Deploy

```bash
cd worker
npx wrangler login          # once, opens a browser
npx wrangler deploy
```

No API key is needed: answers (Gemma 4 26B) and spoken replies (Deepgram
Aura-1) run on Cloudflare Workers AI through the `ai` binding. Optional: to use
Gemini for answers instead, run `npx wrangler secret put GEMINI_API_KEY` with a
key from https://aistudio.google.com/apikey.

The deployed URL will be:

```
https://chaitanya-portfolio-ask.chaitanyachowdary4e3.workers.dev
```

Put that in the portfolio's `.env.local` and in Vercel:

```
VITE_ASK_ENDPOINT=https://chaitanya-portfolio-ask.chaitanyachowdary4e3.workers.dev
```

That variable is public by design — it is only a URL. The key stays on the Worker.

## Contract

```
POST { "question": "..." }  ->  200 { "answer": "..." }
                                4xx/5xx { "error": "..." }
```

The front end treats any non-200 as "use the local rule-based engine instead",
so the assistant keeps working if this is down, unconfigured or out of quota.

## Guards

| Guard | Behaviour |
|---|---|
| Origin allowlist | `ALLOWED_ORIGIN` var; other sites get 403 |
| Rate limit | 20 questions/minute per IP |
| Question length | 500 characters |
| No key set | 503, front end falls back silently |

## Cost

Free. Workers free plan is 100k requests/day. Workers AI gives 10,000 Neurons a
day free: an answer costs about 30, a spoken reply about 400 (Aura-1 is billed
per character). When the day's allowance is used up, the site falls back to its
built-in answers and the visitor's device voice until 00:00 UTC.

## Bot check (Cloudflare Turnstile, optional, free)

Off until both keys are set. When on, a visitor passes one invisible check and
gets a 30-minute pass; bots without it get 401 and the site uses its built-in
answers.

1. Cloudflare dashboard → Turnstile → Add widget: hostname
   `chaitanya.veltore.co.in`, mode **Managed**.
2. Worker secret (paste at the prompt, never in a file):
   `npx wrangler secret put TURNSTILE_SECRET`, then `npx wrangler deploy`.
3. Site key (public) in Vercel → Environment Variables:
   `VITE_TURNSTILE_SITE_KEY`, then redeploy the site.

Set the secret and the site key together: with only the secret, the chat falls
back to built-in answers for everyone.

## Contact form → email (Resend, optional, free tier)

Off until the key is set; the page then keeps using its old route (form
service, or the visitor's mail app). When on, each message goes to
`CONTACT_TO` (wrangler.jsonc) with the visitor as Reply-To. A fixed thank-you
goes back to the visitor only when the Turnstile check is also on and passed.

1. Resend dashboard → Domains: `veltore.co.in` must show **Verified** (its DKIM
   record `resend._domainkey.veltore.co.in` is already in DNS).
2. Resend → API Keys → create a key with **Sending access** for that domain.
3. `npx wrangler secret put RESEND_API_KEY` (paste at the prompt), then
   `npx wrangler deploy`.
