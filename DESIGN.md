# Design

The contract for how Somewhere Good looks and talks. Tokens live in `app/globals.css`; if the design changes, this file changes in the same task.

## Brand core

**Idea.** Somewhere Good is an agent that plans your night out, a day or a whole weekend in a city, from real Google Maps places, and shows its work while it does. The feeling is discovering a city at dusk.

**Personality.** Calm, plain-spoken, honest. Not salesy, not cute, not techy.

**Signature move: the work log.** A short list of the agent's real steps, one line each, with a warm amber check when a step is done. It appears at the two moments that matter and nowhere else:

1. Thinking screen: the steps of this run, live, as the server reports them.
2. Plan result: the steps that produced the plan on screen, folded away under "What the agent did". They are kept with the version, so the block is the same after a reload.

The live log only ever shows events the server sent. Nothing is timed or invented.

**Type voice.** One typeface, Manrope, for everything: headings in 700, text in 400. Few sizes, so the facts (times, prices, distances) read like a normal, calm interface. The only exception is the wordmark, which is a logo.

**Colour meaning.** Night blue is the one thing to tap and the links. Warm amber is light in the city: done steps and highlights, never text. Ink is information. Muted is context. The cool off-white page and white cards are the ground. On the start page photo everything is white.

**Motion personality.** Slow and small. Things rise a few pixels and settle. A button turns into its own result: Save into Saved, Copy link into Copied, Reserve into Booked, PDF into Downloaded. Nothing bounces, nothing loops except the spinner on a step that is still running.

**Copy voice.** Say what the thing does, in short sentences, in the second person. "It" is the agent; there is no "we" and no team. No promises about how the day will feel.

- "Or a Saturday, or the whole weekend. Tell the agent who is coming and when, and it plans the rest."
- "Every place comes from Google Maps. The server drops anything Google did not return."

**Wordmark.** "Somewhere Good", two words, Playfair Display 600 italic, 22px, ink, on the light header bar of every page (`t-wordmark`). It is the only place Playfair appears. Never with a symbol.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--cream` | `#f4f6fa` | Page ground (cool off-white; the name is historical) |
| `--paper` | `#ffffff` | Cards, panels, fields |
| `--red` | `#1d3461` | Night blue: links, the primary action (the name is historical) |
| `--red-dark` | `#13244a` | Hover on night blue |
| `--red-soft` | `#e5eaf4` | Tags, hover grounds, the user's chat bubble |
| `--amber` | `#c9670f` | Done steps and highlights, never text |
| `--amber-soft` | `#fbeadb` | Soft amber ground |
| `--night` | `#0b1326` | Behind the start page photo |
| `--ink` | `#0f1626` | Text and headings |
| `--muted` | `#4b5568` | Secondary text (7.3 to 1 on the page) |
| `--line` | `#dde2eb` | Borders and dividers |
| `--radius-card` | `12px` | Cards, panels, popovers |
| `--radius-control` | `8px` | Buttons, fields, chips you can tap |
| `--shadow-card`, `--shadow-pop` | see CSS | Focused cards, popovers |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | All entrances |

**Corners.** Three only: `rounded-card`, `rounded-control`, and `rounded-full` for round icon buttons, dots and tags that cannot be tapped. Anything you can tap that carries text uses `rounded-control`.

**Type scale.** Manrope only (the wordmark aside). `t-display` (start page headline, 40 to 80px, 700), `t-title` 32 (page titles, 700), `t-heading` 20 (section headings, 700), then `text-lg` 18 (the start page line under the headline, from tablet up), `text-base` 16 (body, place names, inputs), `text-sm` 14 (UI, cards, chat, header links, footer) and `text-xs` 12 (captions). No other sizes outside map pins. Weights 400, 500, 600; 700 for headings only. Times, prices and counts use `tabular-nums`.

**Spacing.** Page padding `px-5` on focused pages and `PAGE_CONTAINER` on the plan. Sections are separated by `mt-12`; a heading sits `mt-4` above its content. Focused pages (start, thinking, about) keep their text column at 560 to 680px.

**Ground.** One photo, Manhattan at dusk (Uran Wang, Unsplash License, credited on About), sits still behind every page under night blue. The start page lies directly on it. Every other page is a light sheet over it: a reading column of 1040px with the city around it, or the full width for the plan. The practice booking sites show none of this.

**Icons.** Lucide, stroke 1.5. No emojis.

## Screens

- **Header:** one light bar on every page. The wordmark on the left, How it works, Your plans, Your places and Agent evaluation in the middle, the GitHub mark on the right, with the handle beside it on wide screens. On a phone the middle links move into the menu.
- **Start page:** the headline and one line sit in the sky; one glass bar sits over the dark water, the skyline between them. The bar holds the city (New York by default), the text field and a round white arrow. Typing and the arrow start planning at once. Under it one link, Or answer a few questions, opens the questions in a card on the same photo. Nothing else: no ideas, no small print.
- **City chooser:** a sheet from the bottom on a phone, a window in the middle on larger screens, over a dimmed page. One list, New York first, then A to Z, with a search on top for any other city.
- **Footer:** night blue with grain and the city lights, Zurich drawn in single lines along the bottom. The wordmark, one line and a Plan button; the site links; "Made by Aram Vartanian" with Website, LinkedIn and GitHub, each showing the handle it leads to. A last row names Google as the source on pages with places.
- **Texture:** dark surfaces (footer, night cards) carry the `grain` and `dot-grid` classes. Over the photo, `CityLights` draws a dot field along the sides that turns amber near the pointer, and a few square lights drifting up. Reduced motion shows one still frame.
- **How it works:** a scroll walkthrough on About. On wide screens the steps scroll on the left and one night card on the right shows the step in focus, with an amber line that fills as you read; on phones each step has its own card.
- **Deleting:** anything that cannot be undone with one tap (a plan, a saved place) is deleted by holding the button; a short tap only says "Hold to delete".
- **Hearts:** saving a place bursts a ring from the heart once and a toast says where it went, with View; removing it offers Undo.
- **Plan actions:** Save, Share and PDF sit at the top right of the plan, on the line with the day and the weather; icons only on a phone.
- **Thinking and plan:** the work log is the only decoration. The plan page has no promotional card.
- **One meaning per control.** Heart saves this place. Save keeps this plan. Reserve opens the restaurant's own booking page, and its label says which one before the tap.
- **Changing a plan:** suggestions and answers are choices (tap to pick, tap again to undo). Nothing runs until Update plan, which sends all of them with the typed words. While it runs, its place shows the progress and Stop.
- **Steps, cards and pins** light each other up. A step goes to its card.
- **Your plans and Your places:** plain lists with dividers, no cards. Empty pages say how to fill them. Delete offers Undo instead of asking first.
- **PDF:** white page, Manrope, night blue headings, no photos.
- **Share page:** says who made the plan (an agent, from Google Maps places) and offers one way to make your own.

## Project bans

- No "personal plan", "concierge", "agency", "our team" or "by hand". Nobody plans by hand here.
- No newsletter. The site says who made it once, on About, in the first person.
- No testimonials, star averages or guest quotes.
- No italic word in a heading, and no "&" as decoration.
- No pill-shaped buttons. Round ends are for tags, the start page bar and its round arrow only.
- No button label on two lines. Labels are short and never wrap (set in `globals.css`); if one does not fit, shorten it.
- No step line in the work log that does not come from a server event.
