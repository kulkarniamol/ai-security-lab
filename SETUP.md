# Setup

About five minutes. Run these in your own terminal.

## 0. What you need

- **A current Node.js LTS release** (the lab was tested on Node 22).
- **An OpenRouter API key**: openrouter.ai, account menu, Keys, Create Key.
- **A Cloudflare account** (the free plan is enough).

## 1. Install

```
cd week6-lab
npm install
```

## 2. Log in to Cloudflare

```
npx wrangler login
```

## 3. Store the OpenRouter key as a Cloudflare secret

```
npx wrangler secret put OPENROUTER_API_KEY
```

Paste the key at the prompt. It is stored encrypted in your Cloudflare
account and never touches a file in this project.

## 4. Run locally

Create a file named `.dev.vars` in this folder with one line:

```
OPENROUTER_API_KEY=your-key-here
```

`.dev.vars` is in `.gitignore`. Then:

```
npm test
npm run rehearse
npm run dev
```

`npm run dev` prints a local URL (usually `http://localhost:8787`).

## 5. Deploy

```
npm run deploy
```

This prints the live URL, `https://week6-lab.<your-subdomain>.workers.dev`.

## 6. Lock it down (do this before any session)

Without this, anyone who sees the URL on your screen can open the lab, read
every prepared attack and spend your OpenRouter credit.

**Require sign-in with Cloudflare Access.** No code change or redeploy.

1. Cloudflare dashboard, Workers & Pages, select the `week6-lab` Worker.
2. Settings > Domains & Routes, then "Enable Cloudflare Access" next to
   workers.dev (and next to Preview URLs, if shown). Cloudflare's newer
   screens may instead show an Access tab with "Protect this Worker behind
   Access".
3. Edit the policy so only your own email address is allowed. You sign in
   with a one-time code sent to that inbox.
4. Check: open the URL in a private browser window. You should see the
   Cloudflare sign-in page, not the lab.

**Cap the spend.** On openrouter.ai, set a credit limit on the key the lab
uses, with a daily reset. A few dollars a day is plenty: a full 12-step
rehearsal costs cents. Once the limit is reached, Run fails until it resets.

**Rehearsing with Access on:** `npm run rehearse -- --url ...` cannot get
past the sign-in. Use plain `npm run rehearse` (runs the lab on your laptop
against the real model, using `.dev.vars`), or rehearse in the browser after
signing in.

**Not yet built:** student access for paid cohorts (per-cohort codes that
expire, rate limits, a spend cap, enforced in the lab's own code). Until it
exists, the lab is instructor-only.

## Settings

In `wrangler.jsonc`:

- `MODEL`: the OpenRouter model. The lab is tuned for
  `meta-llama/llama-3.1-8b-instruct`. A stronger model will resist more
  of the prepared attacks; rerun the rehearsal after any change.
- `PROVIDER_ORDER`: the preferred OpenRouter provider (`Groq`). If
  OpenRouter falls back to another provider, the page says so next to the
  Run button, because the same model can behave differently there.

## If something goes wrong

- **"OPENROUTER_API_KEY is not set"**: step 3 (deployed) or step 4 (local)
  has not been done.
- **Cloudflare auth error on deploy**: run `npx wrangler login` again.
- **"The model provider returned an error"**: the detail shows OpenRouter's
  message. Usually a wrong key or no credit on the account.
- **"The model request did not complete"**: a timeout or network problem.
  Run again.
- **A step gives a different outcome from the one described**: see
  "If a run goes differently" in `PRESENTER-GUIDE.md`.
