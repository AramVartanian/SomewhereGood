# Usable plans

**Status:** built and measured; merged into `main` on 4 Dec 2026 with Version 2 of the start flow (chosen by Aram); not yet on production

## Goal
Close the gap between a good plan and a plan people can use on the day: it can be sent to the people coming, it survives a reload, it shows back what the visitor said (day, group size, budget), it says roughly what it costs, and it leads to a table.

Source: the four-persona test on the test links, the planner eval and what was seen live.

## Out of scope
- Accounts, saved plan history, editing a shared plan by the receiver.
- Automated booking on real sites (unchanged, see `booking-agent.md`).
- A price or one name for the personal plan (needs a decision from Aram).
- Contacting aleno or Lunchgate.

## Shared contract
These shapes are fixed in the foundation commit so the parts can be built separately.

**`lib/plan/types.ts`**
- `WEEKDAY`: `monday` to `sunday`. `WHEN` is `now`, `tonight`, `tomorrow`, `weekend` plus the seven weekdays. A weekday means the next such day, today included.
- `PlanContext.budgetChf?: number | null`: an exact amount per person in CHF that the visitor typed (1 to 2000). When set it wins over the `budget` bucket in the prompt and in the summary row. Choosing a bucket in the picker clears it.
- `PlanPlace.priceRange?: { minChf: number | null; maxChf: number | null } | null`: Google's own price range for the place when it has one, in CHF.

**Storage keys** (sessionStorage): `sg:plan-request` (exists), `sg:plan-state` (new, owned by part A).

**Rate limit buckets** (new): `share` (creating a link), `shareView` (opening one), `shareLookupsDaily` (Place Details lookups by share views across all visitors, 2000 a day).

**Analytics events** (new): `plan_share`, `shared_plan_open`, `shared_plan_cta`, `book_list_open`, `rain_switch`.

## Parts

### A. A plan you can send, and that survives a reload
- `POST /api/share { searchId }` makes a short random id (12 characters, URL-safe) and stores a **skeleton** of the plan under `share:<id>` for 30 days: our own text (title, headings, subtitles, why, highlight, timeline labels and times, day name), place ids and pin numbers. No request text, no chat, no settings. Google's content for a place (name, address, rating, hours, photo, price, coordinates) is not stored in the skeleton.
- `/p/<id>` shows the plan read-only: timeline, sections with cards, map, and a "Make your own plan" link. On view the server fetches each place from Google by id (Place Details, cached for one hour per Google place id, only the misses fetched, within a daily lookup cap for all share views) and fills the skeleton. Sharing the same plan again gives the same link. A place Google no longer returns is left out; a share with no places left answers 404.
- A Share button on the plan: the system share sheet where the browser has one, otherwise "Copy link" and a WhatsApp link. The shared text is the plan title and the link.
- `/p/<id>` is `noindex`, has the plan title as page title, and both routes are rate limited.
- Reload and Back on `/plan`: the page keeps its plans, chat, settings and pins in `sg:plan-state` and restores them without asking the planner again. Starting a new plan from the start page clears it.

### B. Show back what people said
- `lib/plan/extract.ts`: `extractContext(text, now)` reads day (weekday names, today, tonight, tomorrow, weekend), group size ("for 6", "six of us", "2 adults and 2 kids") and a per-person amount ("CHF 50 each", "under 30 francs per person") from free text. Pure, no model call. It only returns what is stated; it never guesses.
- What is typed wins over a setting chosen earlier, for the fields the text names.
- The start page shows what was understood under the text field before planning. The thinking screen and the plan's settings row show the same values. The settings sheet offers the weekdays of the coming week.
- A chat message that names a day, size or amount updates the settings before the plan is refined.
- The server applies the same extraction, so the planner and the page agree. The settings row shows the day the plan is actually for.

### C. What it costs
- `PlanPlace.priceRange` from Google where it exists. Otherwise the price level is turned into a plain Zurich range, marked as an estimate: `$` up to CHF 25, `$$` CHF 25 to 50, `$$$` CHF 50 to 90, `$$$$` from CHF 90, Free is 0.
- `lib/plan/cost.ts`: `estimateCost(plan)` adds up the first place of each section (the timeline stops) into a per-person range and lists the stops that have no price. It never invents a price for a place without one.
- The plan shows one line: "About CHF 60 to 110 per person" with "1 stop has no listed price" when that is the case, and whether that is inside the budget when one is set. Cards show the CHF range instead of `$$`.

### D. From plan to table
- Reserve on the timeline for stops that can be booked.
- "Book these" at the end of the plan: the bookable stops in order, each with its time and the Reserve action.
- A short "Book ahead" note on a card when it is likely to matter: a group of 6 or more, or a well-reviewed place (rating 4.5 or more with 500 or more reviews) on a Friday or Saturday evening. The note states the reason; it does not claim to know availability.

### E. Honest refinements, tight walks, rain
- The corrective check that runs on first plans also runs on refinements.
- When a limit the visitor set cannot be met, the reply says which one and by how much. A reply never says something changed when the plan did not change: if the refined plan has the same places and times as before, the server replaces the reply with a plain line saying so.
- With a walking limit under 10 minutes, a pair of stops over the limit may be joined by a short tram or bus ride when the route data has one; the reply names it.
- With rain, snow or a storm in the forecast, the chat offers "Make it rain-proof".
- `npm run eval:gate`: runs the planner set once and fails when constraint satisfaction drops more than 2 points below the committed baseline or an invented place reaches a plan.

### F. Small things and the public page
- The heading in the red card is readable.
- On phones the bottom bars take less of the screen and the "Map and route" button sits clear of the chat bar.
- `/results`: the measured results, generated from the JSON files in `docs/evals`, linked from the footer.
- `/privacy` and `/impressum`: a privacy page that states what the code actually collects and which services process it, and an Impressum. Both are drafts for Aram to check; the Impressum needs his name and address and is not linked until it has them.

## Risks
- Google content rules: the share stores ids and our own text only, and reads place content fresh. Place Details calls cost money: one hour cache and the `shareView` limit bound it.
- A shared link shows a plan to anyone who has it: no personal text is in it, the id cannot be guessed, and it expires.
- Text extraction can misread: it only fills what is stated plainly, shows the result before planning, and every value can be changed in the settings.
- Price estimates can be wrong: they are labelled as estimates and never shown for places without a price level.

## Acceptance criteria
- [x] A shared link opens the same plan in a fresh browser, with no request text in the page or the stored record. *(`tests/e2e/usable-plans.spec.ts` opens the link in a new browser context and checks the page has no request text; `tests/unit/share-route.test.ts` checks the stored record)*
- [x] The stored share record holds no Google place content beyond ids. *(`tests/unit/share-skeleton.test.ts` and `tests/unit/share-route.test.ts`; place content is cached per Google id for one hour only, `tests/unit/share-store.test.ts`)*
- [x] Reloading `/plan` shows the same plan and makes no request to `/api/plan`. *(`tests/e2e/usable-plans.spec.ts` counts the requests; the saved plan is restored for up to 55 minutes, `tests/unit/persist.test.ts`)*
- [ ] "this Sunday for 6, CHF 50 each" shows Sunday, 6 people and CHF 50 on the start page, in the settings row and in the plan's day. *(start page, the request sent and the settings row in `tests/e2e/understood.spec.ts`; the plan's day comes from the planner and needs a live check)*
- [x] The settings sheet lets a visitor pick any weekday of the coming week. *(`whenOptions` in `tests/unit/plan-settings.test.ts` for every day of the week; the sheet in `tests/e2e/understood.spec.ts`)*
- [x] A plan shows a per-person range and names stops without a price; no price is shown for a place Google has none for. *(`tests/unit/plan-cost.test.ts`)*
- [x] Bookable timeline stops have Reserve, and the plan ends with a "Book these" list. *(`tests/e2e/book-list.spec.ts`)*
- [x] A refinement that changes nothing says so. *(`tests/unit/refine-reply.test.ts`: same title, places, alternatives and times after a change request gets the plain line; questions and the rain switch keep the planner's reply)*
- [x] Planner eval: constraint satisfaction not below the 98.7% baseline by more than 2 points; invented places 0. *(`npm run eval:gate -- --run --yes` on 4 Dec: 99.2% over one trial of 24 cases, 0 invented places, 0 errors, verdict pass; one trial, so read it as "not worse", not as an improvement)*
- [x] The red card heading passes contrast (4.5 to 1). *(`tests/e2e/small-things.spec.ts` measures it)*
- [x] Lint, typecheck, unit tests (coverage 80% or more on `lib/`), build and browser tests pass. *(4 Dec: lint clean, typecheck clean, 1337 unit tests with 95.7% line coverage on `lib/`, build, 171 browser tests)*
