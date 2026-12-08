# Somewhere Good

AI planning concierge for people in Zurich hosting friends and family. Free AI plans with real places from Google Maps; paid personal plans made by the team.

## Read first
- `docs/PRD.md`: the build spec (flow, architecture, data model, phases, acceptance checks)
- `docs/tripadvisor-teardown.md`: the UX model we follow
- `reference/prototype.html`: current look, copy and flow (open it in a browser)
- `reference/tripadvisor/`: screenshots and PDF export of the TripAdvisor planner

## Stack
Next.js App Router, TypeScript, Tailwind, Anthropic SDK (tool use), Google Places API (New), Google Maps JS (`@vis.gl/react-google-maps`), Neon Postgres + Drizzle, Upstash Redis, Vercel.

## Env vars
- `AI_PROVIDER` (`anthropic` by default, or `nebius`: one switch for every model call, planner and booking agent)
- `ANTHROPIC_API_KEY` (needed when the provider is `anthropic`)
- `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`)
- `NEBIUS_API_KEY` (needed when the provider is `nebius`)
- `NEBIUS_MODEL` (default `moonshotai/Kimi-K2.5`; any Nebius Token Factory model with function calling)
- `NEBIUS_BASE_URL` (default `https://api.tokenfactory.nebius.com/v1/`)
- `GOOGLE_MAPS_SERVER_KEY` (Places, server only, never sent to the client)
- `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` (Maps JS only, restricted by HTTP referrer)
- `NEXT_PUBLIC_GOOGLE_MAP_ID` (Map ID from Google Cloud, needed for the numbered map pins)
- `PLAN_FIXTURES` (`1` only for local e2e tests: serves recorded plan streams, disabled on Vercel production)
- `DATABASE_URL`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `ADMIN_PASSWORD`
- `AI_ENABLED` (kill switch: `false` turns planning off without a deploy; on by default)
- `PLAN_RATE_LIMIT_PER_HOUR` (plans per visitor per hour, default 10)
- `PLAN_DAILY_CAP` (plans per day across all visitors, default 500)
- `PRACTICE_SITES` (`1` serves the practice booking sites and the browser agent; local and tests only, refused on Vercel production)
- `BOOKING_RATE_LIMIT_PER_HOUR` (booking system lookups per visitor per hour, default 30)

Keep `.env.example` up to date. Never commit real keys.

Local dev runs on a fixed port, **4747** (`npm run dev`), so it does not clash with other projects. The Google browser key allows `http://localhost:4747/*`; do not change the port without updating the key.

## Rules
- Never show a place the model invented. Only places returned by Google Places in the current request; the server validates every placeId before rendering.
- Thinking steps shown to users must reflect real backend work (tool calls), not fake timers.
- Mobile first: most traffic comes from Instagram.
- Pictograms (Lucide, stroke 1.5), never emojis in the UI.
- No em dashes in any user-facing copy or AI output (also instruct the model).
- Brand: cream `#FBF8F1`, red `#A8232F`, Playfair Display + Inter.
- Keep Google Maps attribution requirements for place data and photos.
- Commit messages: plain and descriptive. No Co-Authored-By lines, no "Generated with" footers, no AI mentions anywhere in commits, PRs, code comments or docs.
- Every terminal command given to the user starts with `cd` into the project directory.
- After any task, list every file changed with its path and one line on what changed.

## Workflow
- Start in plan mode for each phase, confirm the plan, then build.
- Work in small commits per feature.
- Run lint, typecheck and the acceptance checks in `docs/PRD.md` before calling a phase done.

## Skills and code map
- Project skills live in `.claude/skills/`: emil-design-eng (UI polish, motion), product-lens, brainstorming, and the marketing set (copywriting, copy-editing, marketing-psychology, social, launch, content-strategy, customer-research, analytics, community-marketing). Use the design skills for any UI work and the marketing set for landing copy, Instagram content and launch planning.
- Plugins installed at user level (in ~/.claude) load automatically in this project too.
- If `graphify-out/GRAPH_REPORT.md` exists, read it before exploring the codebase, and run `graphify update .` after larger code changes.
