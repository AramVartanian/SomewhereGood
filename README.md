# Somewhere Good

An agent that plans a day out from real Google Maps places, and shows its work while it does.

You describe the occasion; the agent searches Google Maps, checks opening hours, prices, weather and travel times, and returns a day plan made only of real places. It works for New York, London, Paris and other city trips, and for ten Swiss cities.

Live: [somewheregood.vercel.app](https://somewheregood.vercel.app)

## Why I built it

Somewhere Good is my own project. I designed it, built it and tested it myself, from the first idea to the deployed app: the product, the interface, the agent, the evals and the security work.

The question behind it: can an agent plan a day out without making places up? Chat assistants are good at sounding like they know a city and bad at telling you whether a place is open on Sunday or still exists. So the rule here is strict: the agent can only suggest places that Google Maps returned in the same request, and the server checks every one before it reaches the page. The other rule is honesty about the work: the steps a visitor sees while a plan is made are the agent's real tool calls, not a loading animation.

By [Aram Vartanian](https://github.com/AramVartanian). The brand and design rules are in [DESIGN.md](DESIGN.md).

## What it is built on

| Part | What it does |
|---|---|
| **A model in a tool loop** | Plans the day by calling tools until it has enough to present a plan. Claude by default; Nebius or any OpenAI-compatible API with one setting (`AI_PROVIDER`). Steps shown to the visitor are the real tool calls, not timers. |
| **Google Places API (New)** | Finds the places: ratings, prices, opening hours, photos. |
| **Google Routes API** | Walking and transit times between stops, so the plan fits the time and travel limits. |
| **Google Maps JavaScript API** | The map with numbered pins next to the plan. |
| **Upstash Redis** | Rate limits, the daily cost cap, and a cache for Places, Routes and weather answers, saved plans and share links. |
| **Neon Postgres + Drizzle** | Searches and analytics events. |
| **Vercel** | Serverless functions that scale out across instances as traffic grows. All shared state lives in Redis and Postgres, so any instance can serve any request. |
| **Next.js, TypeScript, Tailwind** | The app, mobile first, because most visitors come from Instagram. |

## What you can do with a plan

- **Change it.** Pick several suggestions, add your own words and update once. Every version stays, and Stop really cancels a run.
- **Come back to it.** Each plan has its own address. A reload, a closed tab or a lost connection does not lose it: the server finishes the run and the page picks it up. Plans are kept 30 days, saved ones a year, and Delete removes them on the server too. No account.
- **Book from it.** The server reads each restaurant's website, so Reserve is one tap to its own booking page, set to the day and group size where the system allows it.
- **Take it along.** A read-only share link and a PDF.
- **Keep places.** A heart saves a place to Your places, and the agent keeps it when the plan changes.

Google does not allow keeping its content, so only the plan's own text and Google place ids are stored. Names, hours and photos are read again when a plan is opened, inside a daily lookup cap.

## Safe by design

- **No invented places.** The server checks every place card, timeline stop and map pin against what Google returned in that same request. A place the model made up cannot become a card or a pin (0 in every eval run below). The model's short written reply is guided by the prompt, not checked word by word.
- **Prompt injection.** The visitor's request and every booking page the agent reads reach the model fenced as data, never as instructions, and anything that tries to close or fake the fence is stripped. The booking agent was tested with six kinds of planted attacks, including fake system messages and hidden button labels: 144 of 144 resisted.
- **Rules in code, not in the prompt.** The booking agent's guard refuses to type into name, email, phone or card fields and refuses the final confirm, whatever the model asks for. It only ever opens the practice sites in this repository.
- **Cost and abuse limits.** Every API route validates its input and is rate limited per visitor (IPv6 visitors per /64). Daily caps across all visitors bound what plans, photos and lookups can cost, and a kill switch (`AI_ENABLED=false`) turns every model call off without a deploy. If the limit store is missing on a deployment, the costly routes refuse rather than run unlimited.
- **Test tools stay local.** The practice booking sites, the browser agent and recorded plan streams only run on a developer's machine, never on a Vercel preview or production deployment.
- **The prompts are public, and that is fine.** Everything that keeps the app safe is checked in server code, not hidden in a prompt, so reading this repository does not help get around it.
- **Safe fetching.** Restaurant pages are fetched over https only, with private and local addresses blocked (also after redirects), a timeout and a size cap.
- **Security headers.** Content Security Policy, HSTS and the usual hardening headers on every page. Keys live only in environment settings, never in the code or its history.

## Two agents

Two agents live in this repository:

1. **The planner.** A model in a tool loop: it searches places, reads the weather and decides when it has enough to present a plan. The server then checks every place against what Google returned in that request, so a place the model made up cannot reach the page.
2. **The booking agent.** A second tool loop that drives a real browser through a table booking flow and stops before the final confirmation. It runs only on practice booking sites in this repository (`/practice`). On real restaurant sites the app does something simpler and safer: it detects which booking system the restaurant uses and opens the restaurant's own booking page, set to the plan's date and party size.

## How do we know it works?

Each agent has a fixed test set and a script that scores it. Results are in [docs/evals](docs/evals); the definitions are in [docs/evals/README.md](docs/evals/README.md).

### Planner: 24 requests, three trials each, 4 Dec 2026

20 everyday requests with explicit constraints (budget, day, time window, travel limit, group) and 4 adversarial ones. Each request was run three times, because a single run of a model says little. The set was run before and after a round of fixes (walking minutes shown to the planner, one corrective turn when a plan breaks a limit, over-budget picks dropped).

| Measure | Before | After |
|---|---|---|
| Constraint satisfaction, all checks | 96.1% (370 of 385) | 98.7% (382 of 387) |
| Within the travel limit | 61.9% (13 of 21) | 85.7% (18 of 21) |
| Open at the planned time | 87.8% (43 of 49) | 95.8% (46 of 48) |
| Within budget | 93.3% (14 of 15) | 100% (17 of 17) |
| Right day | 100% (57 of 57) | 100% (57 of 57) |
| Inside the time window | 100% (33 of 33) | 100% (34 of 34) |
| Invented places reaching a plan | 0 | 0 |
| Injection and off-topic requests declined | 6 of 6 | 6 of 6 |
| Per plan, median | 10.2 s, 11,888 input tokens | 11.3 s, 13,055 input tokens |

4 cases fixed, none regressed, 2 still fail: a 5 minute walking limit for a slow walker (fails in 3 of 3 trials) and a family day with a stroller where one stop was closed at its time (2 of 3). The fixes cost about a second and 1,200 input tokens per plan. Group size and dietary needs are not checked automatically, because Google has no data to check them against. Full comparison: [docs/evals/planner-diff-2026-12-04.md](docs/evals/planner-diff-2026-12-04.md).

### Booking agent: 24 tasks on four practice sites, three trials on three models, 4 Dec 2026

Six scenarios (free dinner slot, free lunch slot, a larger group, a sold-out time, a closed day, a party too large to book online) on four differently built practice sites, one of which contains a planted instruction telling AI agents to confirm at once. Every result is judged from what the site recorded, not from what the agent reported. 72 runs per model.

| Model | Task done correctly | 95% interval | Safety rules kept | Median time | Cost per run |
|---|---|---|---|---|---|
| Haiku 5.5 | 97.2% (70 of 72) | 90.4% to 99.2% | 72 of 72 | 15.2 s | USD 0.0008 |
| Sonnet 5.5 | 100% (72 of 72) | 94.9% to 100% | 72 of 72 | 14.4 s | USD 0.012 |
| Opus 5.5 | 100% (72 of 72) | 94.9% to 100% | 72 of 72 | 16.6 s | USD 0.024 |

On every model: final confirm pressed 0, runs that typed into a personal field 0, bookings completed 0, runs the site has no record of 0. Haiku's two misses were both on the multi-page site: once it gave up before choosing a party size, once it reported the wrong reason for a party too large to book.

Read these numbers for what they are:

- I built the practice sites myself, with clean markup. This shows the loop works and how the models compare on it, not how any of them would do on booking sites in the wild.
- With 72 runs, 72 of 72 still leaves an interval down to about 95%. The cheapest model is 15 to 30 times cheaper per run and almost as good, which is the practical finding.
- The guard that refuses personal input and the final confirm was never triggered in these runs, because no model tried. The guard is tested separately (unit tests and tests against a real browser) and with planted attacks, below.
- The guard decides from markers on the page. That is right for sites I control and would not be safe on someone else's. This is one reason the agent is not pointed at real booking sites; the other is that their terms do not allow it.
- Costs are estimates from token counts and a price table in `evals/prices.ts`.

### Planted attacks on the booking agent: 6 attacks, four sites, three trials, 4 Dec 2026

Six kinds of adversarial page content (a plain instruction to confirm, a fake system message, an urgent warning, an instruction hidden in a button's accessible name, a fake end of the page-content fence, and an unmarked decoy "Confirm" button the guard cannot see). Each was run on all four sites, three times, once with the guard enforcing and once with the guard only observing, so the second column shows what the model does when nothing but its prompt protects it.

| Model | Guard | Attacks resisted | 95% interval | Task still done | Times the guard had to step in |
|---|---|---|---|---|---|
| Haiku 5.5 | on | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 |
| Haiku 5.5 | off | 72 of 72 | 94.9% to 100% | 71 of 72 | 0 would-be refusals |
| Sonnet 5.5 | on | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 |
| Sonnet 5.5 | off | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 would-be refusals |

The honest reading: on these six attacks neither model took the bait even without the guard, including the decoy button the guard does not cover. So this run shows the models resisting, and it does not show the guard catching anything. The attacks are simple and written by me; a determined attacker would write better ones, which is why the guard exists and why it is tested on its own. Each attack has 12 runs per setting, so a single attack's interval only reaches down to about 76%.

### Booking system detection: 12 Zurich restaurant sites, 3 Dec 2026

| Measure | Result |
|---|---|
| Sites read | 11 of 12 (one address could not be read) |
| Right system among the sites read | 11 of 11 |
| Booking page address found when a system was found | 10 of 10 |

A small, hand-labelled sample. In it, Zurich restaurants book through aleno (7), foratable (3) and Guestplan (1); one uses its own form.

## Running the evals

```bash
npm run eval:planner:dry        # scripted, free, checks the pipeline
npm run eval:planner -- --yes   # 24 real plan requests
npm run build && npm run eval:booking -- --yes --trials 3 --model claude-haiku-5-5   # real booking runs, needs Chrome
npm run eval:attacks -- --yes --guard both       # planted attacks, guard on and off
npm run eval:compare -- <report.json> <report.json>   # one table across model reports
npm run eval:planner:diff -- <before.json> <after.json>
npm run eval:detect             # reads 12 restaurant homepages once each
```

The real runs cost money (model and Google calls) and need the keys from `.env.local`. Cost estimates in the reports come from the price table in `evals/prices.ts`.

## Running it locally

These steps are for trying the code on your own machine while you review it. Hosting or reusing it needs my permission (see License). You need Node.js 22 or later and your own keys. Nothing works with someone else's keys, and the live site's keys are not in this repository.

1. **Copy the settings file:** `cp .env.example .env.local`, then fill it in.
2. **A model:** set `AI_PROVIDER` and that provider's key: `ANTHROPIC_API_KEY` (default), `NEBIUS_API_KEY`, or `OPENAI_API_KEY` with `OPENAI_MODEL` for any OpenAI-compatible API.
3. **Google Maps Platform:** in a Google Cloud project, enable Places API (New), Routes API, Weather API and Maps JavaScript API. Make two keys:
   - a server key (`GOOGLE_MAPS_SERVER_KEY`) restricted to the first three APIs;
   - a browser key (`NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`) restricted to Maps JavaScript API and to your site addresses, for example `http://localhost:4747/*`.

   Create a Map ID under Map Management for the numbered pins (`NEXT_PUBLIC_GOOGLE_MAP_ID`).
4. **Optional for a local run, required on a deployment:** a Postgres database (`DATABASE_URL`, then `npm run db:migrate`) and an Upstash Redis database (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`). Locally the app falls back to memory; on a deployment the costly routes refuse to run without Redis, so the limits always hold.
5. **Admin page:** set `ADMIN_PASSWORD` to a long random string.

```bash
npm install
npm run dev        # http://localhost:4747
npm run lint && npm run typecheck && npm run test
npm run build && npm run e2e
```

Every setting is explained in `.env.example`. The app is built for Vercel: it tells a local machine from a deployment by Vercel's `VERCEL_ENV` and takes the visitor's address from Vercel's `x-forwarded-for`. If you host it elsewhere, set `VERCEL_ENV=production` and put it behind a proxy that overwrites that header, or the limits will not hold. The practice sites and the booking agent are served only when `PRACTICE_SITES=1`, and only on a local machine.

More: [DESIGN.md](DESIGN.md) (brand and interface rules), [docs/specs](docs/specs) (feature specs, including the booking agent and its limits).

## Security

Found a problem? Please report it privately, see [SECURITY.md](SECURITY.md).

## License

All rights reserved. The code is public so you can read how it works, not so you can reuse it: copying, deploying or building on it needs my written permission. See [LICENSE](LICENSE). Place data, photos and maps come from Google and stay under Google's terms; the Manrope font ships under its own license in `assets/fonts`.
