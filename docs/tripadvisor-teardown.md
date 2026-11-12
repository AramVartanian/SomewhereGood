# TripAdvisor "Plan with AI": how it works

Based on the screenshots in `reference/tripadvisor/` and the exported PDF `munich-export.pdf` (request: Japanese dinner, then cocktails, then clubbing in Munich, group of 3).

## The core idea

It is a chat on the left and a results canvas on the right. The chat is how you talk to it; the canvas is what you get. Every answer from the AI produces a new result set on the canvas, which you can page through (`< 3/3 >`).

The AI never invents places. It searches TripAdvisor's own database of places and reviews, then writes the reasoning around real records. That is why it "works great": the names, ratings, addresses and hours are real data, and the AI only adds the layer of judgment (why this one, in what order).

## Screen 1: entry

- Headline "Let's plan your next trip", subline "Find best-fit hotels and activities from millions of reviews".
- Three context chips above the input: **Dates**, **Travelers**, **Recents**. Context is set once and attached to every request instead of being typed again.
- One input "Ask anything", tip: use `@` to mention a place.
- Three example prompts underneath, each specific (place type + city + qualifier): "Boutique hotels in Bern with rooftop views".

## Screen 2: results canvas

Left (chat):
- Header with "3 travelers" chip (context stays visible and editable).
- Normal chat thread. The AI answers briefly and points at the canvas.
- Generated files appear as cards in the chat (the PDF export card with Download button).
- Input stays at the bottom for follow-ups ("make it cheaper", "save as PDF"). `/` opens commands.

Right (canvas):
- Title: `Results for "<last request>"` with pagination across result sets.
- **Compare my options** toggle: switches cards to a side-by-side comparison.
- **Regenerate unpinned**: you heart (pin) the places you like, then regenerate only the rest.
- Results are grouped into **sections by need**, in the order of the night: "Japanese dinner" ("Dressy start + linger-friendly pacing"), "Slick cocktail bars" ("Proper cocktails, dressy room, not a loud pub vibe"), "Clubs". Each section has a short AI-written subtitle explaining the angle.
- Each section has 1 to 3 **place cards**:
  - Photo carousel, heart (save/pin)
  - Name, price level ($$$$), star rating + review count
  - Category ("Japanese · Sushi", "Nightlife · Bars & Clubs")
  - Badge where it applies ("Highly rated")
  - AI blurb, with the key phrase highlighted ("Polished, night-starts-here vibe, great for a dressy trio before cocktails")
  - Action button (Menu, website)
  - Secondary cards can be compact (name + blurb only, no photo)
- **Map** on the right with all places pinned, ratings on the pins, the selected place highlighted.

## The export

The PDF repeats the structure: per section, numbered places with category, full address, hours (6:00 PM to 11:00 PM), the AI blurb and a "View the recommendation" link. Clean, printable, shareable.

## What to copy for Somewhere Good

1. Real data first, AI on top. Places come from Google Places, the AI picks and explains.
2. Sections in time order for multi-step plans (dinner, bar, club), each with an AI subtitle.
3. Rich cards: photo, rating, price level, category, hours, AI "why", Maps link.
4. Map next to results.
5. Chat follow-ups refine the same plan instead of starting over.
6. Persistent context chips (who, how many, budget, when).
7. Pin and regenerate the rest.
8. Export / share (PDF or share link). This is also the Instagram growth loop.

## Where Somewhere Good is different

- Local, not tourist: built for people who live in Zurich and host visitors, not for trips.
- Group fit is the core question (who is coming, their energy, their budget), not "best rated".
- Every result set ends with the human upsell: "Dive deeper" into a paid personal plan made by the team.
