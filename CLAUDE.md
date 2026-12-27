# Dashboard: instructions for Claude

## Who you're working with
- The owner is not technical. Use plain words, keep replies short, explain any service in a few words
  the first time, and give one next step at a time with exactly what to click or type.
- Say plainly what was tested and what wasn't.

## Rules
- No middleware: every page under `app/(app)/` must itself call `await requireUser()` (`lib/session.ts`) as its first line.
  The layout's check is NOT enough: without its own, a page's data is sent to anyone (found and fixed 27 Dec 2026; a test guards it).
  Every server action in `app/(app)/actions.ts` checks sign-in first. API routes check a key (`lib/keys.ts`).
- Fitness is the core feature. Fitness maths lives in `lib/fitness.ts` with no database code, so it can be
  tested (`tests/logic.test.ts`). Add tests for new logic.
- Mood boards come from Pinterest (browse only). Reminders and to-dos live in Google Tasks.
- One look everywhere, all year, at the owner's request (27 Dec): pink, lilac and dark pink (`PINKS` in `lib/theme.ts`),
  Playfair Display titles, Outfit text, Doto (dotted) key numbers, round soft boxes. No quarterly colours.
- Your centre's sums live in `lib/planner.ts` (tested). No mood tracking: the owner doesn't want it.
- The Content-Security-Policy in `next.config.mjs` blocks anything not listed: add a new image, font or embed host there.
- No emoji in the interface. Keep touch targets at least 44px.

## Checking changes
- `npm test`, then `npm run build` (set `NEXT_TELEMETRY_DISABLED=1`).
- Pages need Google sign-in and the database to run, so say what was only build-checked.

## Design skill (Hallmark)
- `.claude/skills/hallmark` is Hallmark v2.0.0 (MIT, github.com/Nutlope/hallmark, commit 04977e1), copied
  without its test fixtures. Use it only when the owner names it, e.g. `/hallmark audit app/(app)/page.tsx`.
- `audit` only reports; never change files during an audit. A `redesign` needs the owner's yes on a file list first.
- Its advice sits under the rules above: keep the `lib/theme.ts` pinks and the calm, rounded look,
  no emoji, 44px touch targets. Hallmark's no-eyebrow and no-tracked-caps rules are welcome here.
