# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use GitHub's private
reporting instead: the **Security** tab of this repository, then **Report a
vulnerability**. I will answer within a few days.

Helpful to include: what you found, how to reproduce it, and what an attacker
could do with it.

## What counts

- A way to run up model, Google or database costs past the rate limits and daily caps
- A way to make the planner show a place Google did not return, or a link to a site that is not the place's own
- Prompt injection that changes what the server does, not only what the model writes
- Reading, changing or deleting someone else's plan
- Leaking keys, environment settings or server internals

## Out of scope

- Getting the model to write something odd in its own text, when the server still only shows real places
- Rate limits that a large botnet can spread across many addresses (the daily caps still bound the cost)
- The practice booking sites, which only run on a developer's machine
