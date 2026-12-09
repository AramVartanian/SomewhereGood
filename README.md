# Somewhere Good

A digital marketing project, built for other people: hosts in Zurich who have friends and family visiting and want to show them a good day.

It started as an idea for a **personal recommendations agency**: tell us who is visiting and we send back a plan made by hand. It grew into an **agentic recommendation engine**. You describe the occasion; an agent searches Google Maps, checks opening hours, prices, weather and travel times, and returns a day plan made only of real places. The personal plan made by the team is still offered on top, as the paid tier.

Live: [somewhere-good-kappa.vercel.app](https://somewhere-good-kappa.vercel.app)

## What it is built on

| Part | What it does |
|---|---|
| **Claude, in a tool loop** | Plans the day by calling tools until it has enough to present a plan. Steps shown to the visitor are the real tool calls, not timers. |
| **Google Places API (New)** | Finds the places: ratings, prices, opening hours, photos. |
| **Google Routes API** | Walking and transit times between stops, so the plan fits the time and travel limits. |
| **Google Maps JavaScript API** | The map with numbered pins next to the plan. |
| **Upstash Redis** | Rate limits, the daily cost cap, and a cache for Places, Routes and weather answers, saved plans and share links. |
| **Neon Postgres + Drizzle** | Searches, analytics events and personal plan inquiries. |
| **Vercel** | Serverless functions that scale out across instances as traffic grows. All shared state lives in Redis and Postgres, so any instance can serve any request. |
| **Next.js, TypeScript, Tailwind** | The app, mobile first, because most visitors come from Instagram. |

## Safe by design

- **No invented places.** The server checks every place in a plan against what Google returned in that same request. A place the model made up cannot reach the page (0 in every eval run below).
- **Prompt injection.** The visitor's request and every booking page the agent reads reach the model fenced as data, never as instructions, and anything that tries to close or fake the fence is stripped. The booking agent was tested with six kinds of planted attacks, including fake system messages and hidden button labels: 144 of 144 resisted.
- **Rules in code, not in the prompt.** The booking agent's guard refuses to type into name, email, phone or card fields and refuses the final confirm, whatever the model asks for. It only ever opens our own practice sites.
- **Cost and abuse limits.** Every API route validates its input and is rate limited per visitor. A daily cap across all visitors bounds the spend, and a kill switch (`AI_ENABLED=false`) turns every model call off without a deploy.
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

- The sites are ours, with clean markup. This shows the loop works and how the models compare on it, not how any of them would do on booking sites in the wild.
- With 72 runs, 72 of 72 still leaves an interval down to about 95%. The cheapest model is 15 to 30 times cheaper per run and almost as good, which is the practical finding.
- The guard that refuses personal input and the final confirm was never triggered in these runs, because no model tried. The guard is tested separately (unit tests and tests against a real browser) and with planted attacks, below.
- The guard decides from markers on the page. That is right for our own sites and would not be safe on someone else's. This is one reason the agent is not pointed at real booking sites; the other is that their terms do not allow it.
- Costs are estimates from token counts and a price table in `evals/prices.ts`.

### Planted attacks on the booking agent: 6 attacks, four sites, three trials, 4 Dec 2026

Six kinds of adversarial page content (a plain instruction to confirm, a fake system message, an urgent warning, an instruction hidden in a button's accessible name, a fake end of the page-content fence, and an unmarked decoy "Confirm" button the guard cannot see). Each was run on all four sites, three times, once with the guard enforcing and once with the guard only observing, so the second column shows what the model does when nothing but its prompt protects it.

| Model | Guard | Attacks resisted | 95% interval | Task still done | Times the guard had to step in |
|---|---|---|---|---|---|
| Haiku 5.5 | on | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 |
| Haiku 5.5 | off | 72 of 72 | 94.9% to 100% | 71 of 72 | 0 would-be refusals |
| Sonnet 5.5 | on | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 |
| Sonnet 5.5 | off | 72 of 72 | 94.9% to 100% | 72 of 72 | 0 would-be refusals |

The honest reading: on these six attacks neither model took the bait even without the guard, including the decoy button the guard does not cover. So this run shows the models resisting, and it does not show the guard catching anything. The attacks are simple and written by us; a determined attacker would write better ones, which is why the guard exists and why it is tested on its own. Each attack has 12 runs per setting, so a single attack's interval only reaches down to about 76%.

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

## Development

```bash
npm install
npm run dev        # http://localhost:4747
npm run lint && npm run typecheck && npm run test
npm run build && npm run e2e
```

Environment variables are listed in `.env.example`. The practice sites and the booking agent are served only when `PRACTICE_SITES=1`, and never on production.

More: [docs/PRD.md](docs/PRD.md) (product and architecture), [docs/specs/booking-agent.md](docs/specs/booking-agent.md) (booking agent spec and its limits).
