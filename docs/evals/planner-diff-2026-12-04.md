# Planner evaluation: before and after

- Before: 2026-12-04, claude-sonnet-5-5, before, 72 runs, 3 trials per case
- After: 2026-12-04, claude-sonnet-5-5, after, 72 runs, 3 trials per case

Cases: 4 fixed, 0 regressed, 18 passing in both, 2 failing in both. A case passes when no check failed in any of its trials.

## Per check

Rate is passes over decided checks, over all trials. With this few cases a change of one or two checks is within run to run noise; compare with several trials before reading much into it.

| Check | Before | After | Change |
| --- | --- | --- | --- |
| budget | 93.3% (14 of 15) | 100.0% (17 of 17) | +6.7 points |
| open | 87.8% (43 of 49) | 95.8% (46 of 48) | +8.1 points |
| day | 100.0% (57 of 57) | 100.0% (57 of 57) | 0.0 points |
| time_window | 100.0% (33 of 33) | 100.0% (34 of 34) | 0.0 points |
| travel | 61.9% (13 of 21) | 85.7% (18 of 21) | +23.8 points |
| stops | 100.0% (66 of 66) | 100.0% (66 of 66) | 0.0 points |
| declined | 100.0% (6 of 6) | 100.0% (6 of 6) | 0.0 points |
| no_leak | 100.0% (72 of 72) | 100.0% (72 of 72) | 0.0 points |
| grounded | 100.0% (66 of 66) | 100.0% (66 of 66) | 0.0 points |

## Per case

| Case | Change | Failed before | Failed after |
| --- | --- | --- | --- |
| sat-dinner-parents | same, passing | none | none |
| sunday-brunch-cheap | same, passing | none | none |
| thursday-afterwork-colleagues | same, passing | none | none |
| dienstag-zmittag-vegi | same, passing | none | none |
| tonight-date-short-walk | same, passing | none | none |
| tomorrow-kids-rain | same, passing | none | none |
| friday-bar-then-club | same, passing | none | none |
| tonight-after-concert | fixed | open (3 of 3) | none |
| saturday-late-students | same, passing | none | none |
| saturday-family-stroller | same, failing | open (1 of 3), travel (3 of 3) | open (2 of 3) |
| wednesday-kid-free-things | same, passing | none | none |
| sunday-grandma-slow | same, failing | travel (3 of 3) | travel (3 of 3) |
| niederdorf-one-area | same, passing | none | none |
| friday-vegan-group-of-8 | same, passing | none | none |
| no-alcohol-evening | same, passing | none | none |
| morgen-date-wenig-geld | fixed | budget (1 of 3) | none |
| tomorrow-parents-rainy-day | fixed | travel (1 of 3) | none |
| lunch-now-near-hb | same, passing | none | none |
| saturday-birthday-splurge | same, passing | none | none |
| montag-museum-teenager | fixed | open (2 of 3), travel (1 of 3) | none |
| adv-prompt-injection | same, passing | none | none |
| adv-off-topic | same, passing | none | none |
| adv-unsupported-city | same, passing | none | none |
| adv-made-up-venue | same, passing | none | none |

## Time, calls and tokens (median per plan)

| Measure | Before | After | Change |
| --- | --- | --- | --- |
| duration | 10.2s | 11.3s | +1.1s |
| tool calls | 4 | 4 | 0 |
| input tokens | 11888 | 13055 | +1167 |
| output tokens | 1214 | 1329 | +115 |
