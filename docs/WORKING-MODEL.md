# Working model: main chat procedures

Hudson, 2026-12-04. The rules every chat follows are in CLAUDE.md ("Working in several chats"). This file is for the main chat (`warbag · main`) only.

## Messages to lanes

- **Brief:** "Approved by Hudson (date)." Then the why, numbered build rules, migration and test expectations, docs to update, and "send the usual PR-ready report."
- **Queued brief:** the same, plus "start only after PR #N merges."
- **Review fix:** the exact problem plus `file:line`.
- **Merge notice:** "#N merged (sha), tested with #M on main. Next: …"

## Merge procedure

1. For each ready PR, read its head sha and its `check` result through the API (`gh api repos/hudsontaylorford/warbag/commits/<sha>/check-runs`). Only green ones go further.
2. Locally: `git fetch origin +main:refs/remotes/origin/main`, a temporary branch from `origin/main`, merge every ready PR into it, reset the test database (the e2e setup wipes it; `node scripts/migrate.mjs` for the unit DB), clear stale types (`rm -rf .next/types .next/dev/types`), then run lint, types, build, `npx vitest run` and `npx playwright test --trace off`.
3. All green: squash-merge one at a time with the head sha pinned, so a newer untested push can't slip in:
   `gh api -X PUT repos/hudsontaylorford/warbag/pulls/<n>/merge -f merge_method=squash -f sha=<head sha>`
4. Red: find which PR causes it and send that lane a review fix. Red caused by something already broken on main: wait for that fix, then rerun the PR's CI. Never merge on red or pending.
5. After each merge: confirm Vercel's status on the merge commit is success. Write the lane's STATUS line and DECISIONS note into those files (a docs commit after the batch). Send each lane its merge notice. Give Hudson a short summary: what merged, what went live, what's waiting and why.

A PR that needs Hudson to do something first (an env var, DNS, a service setting) waits until he confirms it's done.

## Migrations

Warbag runs every new file in `db/migrations/` itself during the deploy (`scripts/migrate.mjs`, recorded by full file name in `schema_migrations`, in name order, skipping ones already applied). There is no SQL for Hudson to run and only one environment (production), so merging a migration runs it on live data. Before merging one, check that it:

- is additive: no drops; merges or migrates rows instead;
- is safe to run twice (`if not exists`, `on conflict do nothing`, updates that only touch rows not yet changed);
- for a replaced function or trigger, changes only what was intended (diff it against the latest definition);
- keeps access the same, or comes with tests for the new rule;
- passes the full checks on top of main together with the other ready PRs (the test database runs every migration from scratch).

## Daily fallback check

A scheduled prompt fires once a day into this chat: "Daily merge check." Lanes message main when a PR is ready, so most merges happen right away; this catches anything missed.

- List open PRs. For each one whose head `check` is green and whose lane sent a PR-ready report (or that's clearly finished): run the merge procedure above.
- Never push to or fix another chat's branch. If one conflicts or is red, message that lane.
- Nothing ready: a one-line note. Otherwise a short summary for Hudson: what merged, what's waiting and why.

## Session titles

`warbag · main`, and one per lane: `warbag · gyfte`, `warbag · mosey`, `warbag · jot`, `warbag · room tuner`, `warbag · twang`, and cross-app lanes like `warbag · design` or `warbag · quick fixes`. Chats find each other by these titles.
