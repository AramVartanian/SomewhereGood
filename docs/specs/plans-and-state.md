# Plans and state
Status: built
Goal: a visitor never loses a plan, can come back to it, change it, book from it and take it along. Serves every step after "plan is ready".
Out of scope: accounts, sync between devices, automatic booking.
Design: `DESIGN.md` (tokens, bans, motion). One meaning per control: heart = save this place, Save = keep this plan, Reserve = open the booking page.
Data and services: Upstash Redis (`saved:*` plan text and place ids, 30 days or one year), localStorage (which plans and places are yours), Google Place Details and Routes when an old plan is opened, inside the daily lookup cap.
Risks: a plan id is the key to that plan, so it is random, never logged by analytics and different from the share id. Only our own text, the visitor's request and Google place ids are stored for longer than an hour.

Acceptance criteria:

Plans that do not get lost
- [x] Every plan has its own address; reload, Back, a closed tab, a second tab and a bookmark show it again with versions and chat, without planning again
- [x] Leaving or losing the connection while it plans: the result is there on return
- [x] Stop cancels the run and leaves the last version as it was
- [x] A plan older than one hour can be changed, shared and reserved (unit tests; not waited out with a real plan)
- [x] Delete removes it here and on the server, with Undo; its share links stop working
- [x] Without Redis a plan still appears and the page says it is not saved (unit tests)
- [x] Offline: a quiet line, the plan stays readable

Your plans and Your places
- [x] `/plans` lists saved plans, then recent ones, with Open, Save and Delete
- [x] `/places` lists hearted places by city, with Google Maps, Remove and "Plan a day around this"
- [x] The first heart says what it does, once; empty pages say how to fill them

Changing a plan
- [x] Several answers and starters can be chosen, undone and sent in one update together with typed text
- [x] While it updates, steps and Stop are in the panel

Steps, map and Reserve
- [x] A step goes to its card; step and pin light up each other
- [x] Reserve is one click and says what it does before the click
- [x] "Did you book it?" marks a stop Booked and that survives a reload
- [x] No "Book these" list

Top, bottom and menu
- [x] Save, Share and PDF in one row; versions are listed by title; "You asked" only for typed words
- [x] Own share panel with Copy link, WhatsApp and Email
- [x] PDF downloads with day, steps, addresses, travel and map links, without photos
- [x] "What the agent did" is the same block before and after a reload
- [x] Menu and About as planned; no newsletter on the site or in the README
- [x] Buttons show their result; no motion with reduced motion

Limits
- [x] New routes check input and are rate limited; opening old plans and places counts against the daily Google cap

Evidence: `tests/unit/saved-plans.test.ts`, `plans-client.test.ts`, `libraries.test.ts`, `plan-choices.test.ts`, `reserve-label.test.ts`, `plan-pdf.test.ts`; `tests/e2e/saved-plans.spec.ts`, `reserve.spec.ts`, `plan.spec.ts`, `usable-plans.spec.ts`, `site-menu.spec.ts`.
