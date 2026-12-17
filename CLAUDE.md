# Dashboard: instructions for Claude

## Who you're working with
- The owner is not technical. Use plain words, keep replies short, explain any service in a few words
  the first time, and give one next step at a time with exactly what to click or type.
- Say plainly what was tested and what wasn't.

## Rules
- No middleware: each page is under `app/(app)/`, whose layout calls `requireUser()` (`lib/session.ts`).
  Every server action in `app/(app)/actions.ts` checks sign-in first. API routes check a key (`lib/keys.ts`).
- Fitness is the core feature. Fitness maths lives in `lib/fitness.ts` with no database code, so it can be
  tested (`tests/logic.test.ts`). Add tests for new logic.
- Mood boards come from Pinterest (browse only). Reminders and to-dos live in Google Tasks.
- Colours come from the quarter's palette (`lib/theme.ts`); a Pinterest board "Theme · Qn" overrides the accent.
- No emoji in the interface. Keep touch targets at least 44px.

## Checking changes
- `npm test`, then `npm run build` (set `NEXT_TELEMETRY_DISABLED=1`).
- Pages need Google sign-in and the database to run, so say what was only build-checked.

## Design skill (Hallmark)
- `.claude/skills/hallmark` is Hallmark v2.0.0 (MIT, github.com/Nutlope/hallmark, commit 04977e1), copied
  without its test fixtures. Use it only when the owner names it, e.g. `/hallmark audit app/(app)/page.tsx`.
- `audit` only reports; never change files during an audit. A `redesign` needs the owner's yes on a file list first.
- Its advice sits under the rules above: keep `lib/theme.ts` palettes, the calm light "Gallery" look,
  no emoji, 44px touch targets. Hallmark's no-eyebrow and no-tracked-caps rules are welcome here.
