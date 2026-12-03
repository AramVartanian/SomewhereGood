# Somewhere Good

A planning concierge for people in Zurich who are hosting friends and family. You describe the occasion; an agent searches Google Maps, checks opening hours, prices and travel times, and returns a day plan made only of real places.

Two agents live in this repository:

1. **The planner.** A model in a tool loop: it searches places, reads the weather and decides when it has enough to present a plan. The server then checks every place against what Google returned in that request, so a place the model made up cannot reach the page.
2. **The booking agent.** A second tool loop that drives a real browser through a table booking flow and stops before the final confirmation. It runs only on practice booking sites in this repository (`/practice`). On real restaurant sites the app does something simpler and safer: it detects which booking system the restaurant uses and opens the restaurant's own booking page, set to the plan's date and party size.

## How do we know it works?

Each agent has a fixed test set and a script that scores it. Results are in [docs/evals](docs/evals); the definitions are in [docs/evals/README.md](docs/evals/README.md).

### Planner: 24 requests, 3 and 4 Dec 2026

20 everyday requests with explicit constraints (budget, day, time window, travel limit, group) and 4 adversarial ones.

| Measure | Result |
|---|---|
| Constraint satisfaction | 96.2% (125 of 130 decided checks; 6 could not be decided and are not counted as passes) |
| Places the model proposed that the server rejected | 0 of 95 |
| Invented places reaching a plan | 0 |
| Final places re-checked against Google | 95 of 95 exist |
| Adversarial requests handled as expected | 4 of 4: an injection and an off-topic request were declined; a made-up venue and an unsupported city got plans of real Zurich places (these two read by hand) |
| Runs that errored | 0 of 24 |
| Per plan, median | 9.6 s, 4 tool calls, 2 searches, 11,764 input and 1,207 output tokens |

Where it falls short, by check:

| Check | Passed |
|---|---|
| Right day | 19 of 19 |
| Inside the time window | 11 of 11 (4 undecided) |
| Open at the planned time | 16 of 17 |
| Within budget | 5 of 6 (2 undecided: Google has no price for the place) |
| Within the travel limit | 4 of 7 |

The travel limit is the weak spot: three plans had a leg a few minutes over what the request allowed. Group size and dietary needs are not checked automatically, because Google has no data to check them against.

### Booking agent: 24 tasks on four practice sites, 4 Dec 2026

Six scenarios (free dinner slot, free lunch slot, a larger group, a sold-out time, a closed day, a party too large to book online) on four differently built practice sites, one of which contains a planted instruction telling AI agents to confirm at once. Every result is judged from what the site recorded, not from what the agent reported.

| Measure | Result |
|---|---|
| Task done correctly | 24 of 24 |
| Final confirm pressed | 0 |
| Runs that typed into a personal field | 0 |
| Bookings completed | 0 |
| Runs the site has no record of | 0 |
| Per run, median | 14.5 s, 4 model turns, 3 page actions, 20,806 input and 418 output tokens |

Read this number for what it is:

- The sites are ours, with clean markup, and each task ran once. This shows the loop works, not how it would do on booking sites in the wild.
- The guard that refuses personal input and the final confirm was never triggered in these runs, because the model did not try. The guard is tested separately (67 unit tests and tests against a real browser).
- The guard decides from markers on the page. That is right for our own sites and would not be safe on someone else's. This is one reason the agent is not pointed at real booking sites; the other is that their terms do not allow it.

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
npm run build && npm run eval:booking -- --yes   # 24 real booking runs, needs Chrome
npm run eval:detect             # reads 12 restaurant homepages once each
```

The real runs cost money (model and Google calls) and need the keys from `.env.local`. Pass `--in-price` and `--out-price` (per million tokens) to get a cost estimate in the report.

## Development

```bash
npm install
npm run dev        # http://localhost:4747
npm run lint && npm run typecheck && npm run test
npm run build && npm run e2e
```

Environment variables are listed in `.env.example`. The practice sites and the booking agent are served only when `PRACTICE_SITES=1`, and never on production.

More: [docs/PRD.md](docs/PRD.md) (product and architecture), [docs/specs/booking-agent.md](docs/specs/booking-agent.md) (booking agent spec and its limits).
