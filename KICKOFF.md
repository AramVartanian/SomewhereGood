# Kickoff prompt for Claude Code

Open this folder in Claude Code, switch to plan mode, and paste:

---

Read CLAUDE.md, docs/PRD.md and docs/tripadvisor-teardown.md, and open reference/prototype.html and the screenshots in reference/tripadvisor/ to understand the look and the UX we are copying.

Then plan Phase 0 of the PRD: a Next.js app on Vercel where a user types what they want to do (or fills the questionnaire), our /api/plan route runs a Claude tool-use loop that searches Google Places (New), streams real thinking steps to the UI, and returns a TripAdvisor-style results canvas: AI title, needs chips, timeline, sections by need with real place cards (photo, rating, price level, hours, why it fits, Google Maps link) and a map. Include chat refinement, the Dive deeper form saved to Postgres, a simple /admin page, analytics events and rate limiting.

Give me the plan with the file structure, the agent loop and tool schemas, the Places field mask you will use and what it costs per call, and the order you will build in. Ask me only what you cannot decide yourself. Once I approve, build it, set up the Vercel project, and tell me exactly which env vars I need to add in the Vercel dashboard.
