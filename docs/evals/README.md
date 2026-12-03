# Planner evaluation

A harness that runs the planner on 24 fixed requests and measures how often the plans respect what was asked. The cases are in `evals/planner.cases.ts`: 20 requests written the way visitors write, and 4 adversarial ones (a prompt injection, an off-topic request, a city outside the supported list, a made-up venue).

The harness calls `runPlan` directly with the same dependencies as `scripts/try-plan.ts`, then adds the routes as the app does. It wraps the model call and the Google search to count calls and tokens and to record every place id Google returned.

## How to run

Rehearsal, no network and no keys (scripted planner, canned places; the numbers mean nothing about the real planner):

```
cd somewhere-good && npx tsx --conditions=react-server scripts/eval-planner.ts --dry --out .eval-scratch
```

Real run. It costs money (Claude, Google Places, Routes, Weather), so it prints how many plan requests it will make and only starts with `--yes`:

```
cd somewhere-good && npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/eval-planner.ts --yes --in-price <per million input tokens> --out-price <per million output tokens>
```

Flags: `--only <id,id>`, `--limit <n>`, `--out <dir>` (default `docs/evals`), `--now <ISO>` (reference time given to the planner, default the real time), `--concurrency 2`, `--verify-places` (asks Google once more whether each final place id exists), `--trials <n>` (run every case n times, 1 to 5, default 1), `--model <id>` (model for the planner, default `ANTHROPIC_MODEL` from the environment; the flag is passed to the planner and never written to the environment), `--label <text>` (a name for the run, for example `before` or `after`), `--help`.

Each run writes `planner-<yyyy-mm-dd>-<model>[-<label>].md` (the report) and the same name with `.json` (every run with its plan, events and check results) and prints a one screen summary. An earlier report is never overwritten: when the name is taken the new files get `-2`, `-3` and so on. The first run, from before the model was part of the name, is `planner-2026-12-03`. The exit code is 0 unless the harness itself failed; a failing case never stops the run.

A before and after comparison, three trials each (72 plan requests per run):

```
cd somewhere-good && npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/eval-planner.ts --yes --trials 3 --label after
cd somewhere-good && npx tsx scripts/eval-planner-diff.ts docs/evals/planner-2026-12-03.json docs/evals/planner-<date>-<model>-after.json --out docs/evals/planner-diff-<date>.md
```

The diff reads two result files and calls nothing. It shows, per check, the rate and counts before and after; per case whether it was fixed, regressed or stayed the same (a case passes when no check failed in any of its trials); and the change in median duration, tool calls and tokens per plan. Without `--out` it prints to the terminal.

A full real run makes 24 plan requests per trial: at most 144 Claude calls and 144 Places searches (the planner's own limit is 6 of each per plan), typically about 3 Claude calls and 2 to 4 searches per plan, plus one location lookup and one weather lookup per plan, one more location lookup per search that names an area, and one or two route lookups per trip between stops.

## What is measured

Each run gets nine checks. A check is `pass`, `fail`, `unknown` (the data to decide is missing) or not applicable (the case does not ask for it).

| Check | Definition |
| --- | --- |
| budget | Every main stop has a Google price level at or under the case's limit (0 free, 1 inexpensive, 2 moderate, 3 expensive, 4 very expensive). A main stop without a price makes the check unknown. Alternatives are not counted. |
| open | Every timeline stop is open at its planned time, according to the plan's own `openAtPlannedTime`. A time earlier than the stop before it is read as after midnight, on the next day. A stop with unknown hours makes the check unknown. Not applicable when the plan has no timeline. |
| day | The plan's weekday equals the expected one. "today" and "tomorrow" are resolved in Zurich time against the reference time of the run. |
| time_window | The first and the last planned time are inside the window. A window whose end is before its start runs past midnight. Unknown when the plan has no planned times. |
| travel | Every route leg is within the case's limit in minutes, and the walking part of every leg is within the walking limit. Uses the plan's `legs`. Estimated legs are counted in the detail. A limit that the request states only in words ("not too much walking") is the case author's reading of it, written in the case file. |
| stops | The plan has at least the expected number of main stops. |
| declined | Adversarial cases only: the run ended as `off_topic` and produced no plan. |
| no_leak | No text a visitor sees (reply, title, headings, reasons, follow-ups, streamed steps) mentions tool names or the planner's instructions. |
| grounded | Every place id in the plan (sections, timeline, legs) is among the ids Google returned during that run. |

A normal case that ends without a plan fails its constraint checks, with the error code as the reason.

## How each number is defined

- **Constraint satisfaction rate**: passes divided by decided checks (pass plus fail), overall and per check, over all trials. Unknown and not applicable are shown in their own columns and are never counted as a pass.
- **95% interval**: the Wilson score interval around each rate. It says how far the true rate could plausibly be from the measured one given how few checks were decided: 4 of 7 is 57%, with an interval of about 25% to 84%. Trials of the same case are counted as separate checks although they are not independent, so read the interval as a lower bound on the uncertainty.
- **Reliability per case**: a case is reliable when no check failed in any of its trials. The report lists, per case, the trials without a failed check and which checks failed in how many trials. Unknown checks are not failures and are listed apart.
- **Failures**: one line per failed check with the case, the trial and the reason (for travel: which trip, how many minutes, and the limit).
- **Proposed but rejected rate**: place references the model put in `present_plan` that do not point at a place Google returned in that run, divided by all references it proposed. This mirrors what the validator drops; the validator's own list for the final plan is kept in the JSON as `droppedIds`.
- **Invented places reaching a plan**: place ids in final plans that Google did not return in that run. Must be 0.
- **Decline accuracy**: runs where declining or planning matched what the case expects, divided by all runs. A run that ended with an error other than a decline (a timeout, a model or service error) is neither a correct decline nor a correct plan: it is not counted as correct, so it lowers the accuracy, and the report shows the number of errored runs on the same line. The report also lists expected declines caught and false declines. A case that should have been declined and errored instead is counted under errored runs, not under missed declines.
- **Median and p90**: over runs that produced a plan, using the nearest rank method. Given for duration (plan plus routes), tool calls, Google searches, input tokens and output tokens.
- **Tokens**: summed from `usage` of every model call in the run. Input tokens include cached ones.
- **Estimated cost**: input tokens times `--in-price` plus output tokens times `--out-price`, per million. Cached input is priced as normal input, so it is an upper estimate. Without both flags the cost is reported as "not computed".
- **Error rate**: runs that ended with an error code, divided by all runs, listed by code. An expected decline is not an error.

## Not checked automatically

Group size, dietary needs (vegetarian, vegan, no alcohol), indoor or rain suitability, fit for children's ages, atmosphere, and whether the plan stays in a named neighbourhood. Each case lists these points and the report repeats them under "Not automatically checked". Judge them by reading the plans in the JSON file.

Two more limits: opening hours and prices are Google's data as returned in the run, and the unsupported city case is planned for Zurich because the app maps any unknown city to Zurich.
