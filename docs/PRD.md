# Somewhere Good: build spec

Tagline: "Your people & the perfect plan."
An AI concierge that turns "friends are visiting, what should we do?" into a real plan with real places, plus a paid option where the team curates a personal plan.

Read `docs/tripadvisor-teardown.md` first: the UX model is TripAdvisor's "Plan with AI".

## 1. Context

- Team project (Digital Marketing, Zurich): Gloria, Dia, Victoria, Andreea. Deck: `reference/pitch-deck.pptx`.
- Customer: new Zurich residents (20 to 35, up to 2 years in Zurich) hosting friends or family.
- Timeline from the deck: build and test by 3 Dec, **launch MVP by 10 Dec 2026**, learning targets by 17 Dec: 20 qualified visitors, 10 completed searches/questionnaires.
- Priority channel: Instagram, so mobile first.
- Free: automatic AI suggestions. Paid (concept, pricing still being tested): personal plan made by the team.
- Existing prototype: `reference/prototype.html` (single-file, works as a design and flow reference: landing, thinking screen, results, filters, Dive deeper form). Reuse its look, copy and flow, not its code structure.

## 2. User flow

1. **Landing**: logo, tagline, one big input ("What do you want to do?"), location chip (default Zurich), context chips (Who, How many, Budget, When), 4 to 5 example prompts. Link to the guided questionnaire as the alternative.
2. **Thinking**: real progress, streamed from what the backend is actually doing:
   - "Understanding what you need" → show extracted needs as chips (Dinner, Sushi, Clubbing after, No budget limit, 3 people)
   - "Searching Google Maps for sushi near Kreis 1" (one line per real tool call)
   - "Comparing 14 places on rating, price and distance"
   - "Building your plan"
3. **Results canvas** (desktop: chat left 380px, results middle, map right; mobile: results full width, map as a toggle, chat as a bottom input):
   - Eyebrow "AI suggestion", AI-written title ("A classy sushi dinner and night out"), the original request small and italic, needs chips.
   - Optional timeline when the request is a sequence (19:30 dinner, 22:00 bar, 23:30 club, with walking time between).
   - Sections by need, each with AI subtitle and 1 to 3 place cards.
   - Place card: Google photo, name, rating + count, price level, category, open hours for the planned day, AI "why it fits" (highlight key phrase), area, buttons: Open in Google Maps, Website/Menu, heart (pin).
   - Map with numbered pins matching the timeline.
   - Context chips/filters stay editable at the top; changing one re-runs the plan.
   - "Dive deeper" block after the results.
4. **Refine in chat**: "cheaper", "closer to Langstrasse", "swap the club", "add brunch tomorrow". Same session, new result set, pagination between sets.
5. **Dive deeper (paid concept)**: form (name, email, date, group, notes). Pre-filled with the request and the current plan. Saved to DB. Confirmation screen. No payment in Phase 0.
6. **Questionnaire** (alternative entry): same questions as the prototype, converted into a request and sent through the same pipeline.

## 3. Architecture

- **Next.js (App Router) + TypeScript + Tailwind**, deployed on **Vercel**.
- `POST /api/plan`: streams events (SSE or AI SDK stream) to the client.
- **Claude API** (Anthropic SDK) with tool use. Model from env `ANTHROPIC_MODEL`, default `claude-sonnet-5-5`. `AI_PROVIDER=nebius` sends every model call to Nebius Token Factory instead (OpenAI-compatible API, `NEBIUS_MODEL`), through `lib/ai/`.
- **Google Places API (New)**, server-side only.
- **Map**: Google Maps JavaScript API via `@vis.gl/react-google-maps` with a separate browser key restricted by HTTP referrer.
- **DB**: Postgres (Neon via Vercel Marketplace) with Drizzle. Tables below.
- **Analytics**: Vercel Web Analytics + custom events.
- **Rate limit**: Upstash Redis ratelimit per IP (10 plans/hour) to cap spend.

### Agent loop in `/api/plan`

1. Input: `{ request, location, context: {who, size, budget, when}, previousPlan?, pinnedPlaceIds? }`.
2. Claude system prompt: local concierge for the given city; must only recommend places returned by `search_places`; must group by need; must respect budget, group and distance; never use em dashes; warm, helpful, stylish tone.
3. Tools:
   - `search_places({ query, near?, priceLevels?, openNow?, maxResults })` → Places Text Search. Returns a compact list (id, name, address, lat/lng, rating, count, priceLevel, primaryType, openingHours, googleMapsUri, websiteUri, first photo name). Cap at 6 calls per request.
   - `get_place_details({ placeId })` optional, only for hours on a specific day.
   - `present_plan({ title, needs[], timeline[], sections: [{ heading, subtitle, places: [{ placeId, why, highlight }] }] })` → final structured output. Server validates every `placeId` exists in this request's search results; drops anything else.
4. Stream to client: `needs` event, one `step` event per tool call (human-readable text), then the `plan` event hydrated with real Places data (the AI only supplies placeId + why).
5. Pinned places (pin and regenerate): passed in, kept fixed, the model only replaces the rest.

### Places API notes (verify against current Google docs before building)

- Text Search: `POST https://places.googleapis.com/v1/places:searchText` with headers `X-Goog-Api-Key` and `X-Goog-FieldMask`. Use `locationBias` circle around the user's location.
- The field mask decides the billing tier. Name/address/location/maps link sit in Pro (5,000 free calls a month). Rating, price level, opening hours and website push the call into Enterprise (fewer free calls). Decide the mask consciously and keep it minimal.
- Photos: `GET https://places.googleapis.com/v1/{photoName}/media?maxWidthPx=800`, proxied via `/api/photo?name=` so the server key is never exposed. Cache responses.
- Cache search results 24h (key: query + location + filters) in Redis to save calls.
- Attribution: follow Google's display requirements (Google Maps attribution near place data, photo author attributions).

## 4. Data model (Phase 0)

- `searches`: id, created_at, request, location, context jsonb, plan jsonb, model, tool_calls int, duration_ms, session_id, utm jsonb
- `paid_requests`: id, created_at, search_id, name, email, visit_date, notes, plan_snapshot jsonb, status (new | in_progress | sent)
- `events`: id, created_at, session_id, name (landing_view, search_started, results_shown, card_maps_click, refine, dive_deeper_click, paid_submitted), props jsonb

Simple internal page `/admin` (password via env `ADMIN_PASSWORD`) listing searches and paid requests, so the team can fulfil paid plans and count KPIs.

## 5. Design

- Colors: cream `#FBF8F1`, paper `#FFFDF8`, red `#A8232F` (hover `#861A24`), soft red `#F5E3E1`, ink `#2A1C1C`, muted `#7A6A66`, line `#E9DFD3`.
- Type: Playfair Display (headings, logo), Inter (UI).
- Pictograms, not emojis: Lucide icons, stroke 1.5, in red.
- Logo: `reference/brand/logo.png`. Tone: warm, helpful, stylish.
- Mobile first. Rounded cards (20px), pill buttons, generous spacing. See `reference/prototype.html` for the full look.

## 6. Phases

**Phase 0: MVP (target: deployed and tested by 3 Dec, launch 10 Dec)**
- Landing with input, location, context chips, examples
- `/api/plan` agent loop with Places search, streaming thinking steps
- Results canvas: title, needs, timeline, sections, place cards with photos, map
- Refine via chat (new result set, pagination)
- Questionnaire entry
- Dive deeper form saved to DB, admin page
- Analytics events, rate limiting, error states (no results, API down), OG image for Instagram link previews

**Booking and measurement (built 4 Dec, see `docs/specs/booking-agent.md`)**
- Reserve on place cards: detects the restaurant's booking system and opens its own booking page with date and party size set
- Practice booking sites and a browser agent that books on them and stops before confirming
- Eval sets and reports for the planner, the booking agent and detection (`docs/evals/`)

**Phase 1**
- Pin and regenerate unpinned
- Share link per plan (`/p/[id]`) and PDF export
- Compare toggle

**Phase 2**
- Team-curated places table blended into results (boosted, "Our pick" badge)
- Stripe for paid plans
- Saved plans / accounts

## 7. Acceptance checks (Phase 0)

- "Aperol, then Japanese food, then clubbing, money no issue, 3 girls" in Zurich returns three sections in that order, real places only, all with working Maps links, a timeline, and walking-distance logic between stops.
- "Parents visiting, full day, not too much walking" returns low-energy options, no clubs.
- "Barcelona for 3 days" works with location Barcelona.
- Every place shown exists in Google Places (no invented names). Test by forcing the model to answer without tools: the server must reject it.
- A full plan finishes in under 25 seconds; first thinking step appears in under 2 seconds.
- Lighthouse mobile performance 85+.
- No API key reaches the browser except the referrer-restricted Maps JS key.

## 8. Costs (per month, MVP scale)

- Google Places: free allowance per SKU each month, then per 1,000 calls. At 3 to 6 searches per plan, the free tier covers hundreds of plans. Needs a billing account.
- Claude API: roughly 1 to 3 Rappen per plan with Sonnet. Prepaid credits.
- Vercel: Hobby is free but non-commercial only; switch to Pro ($20/month) before charging for paid plans.
- Neon, Upstash: free tiers are enough.
