# Dashboard

Your private personal dashboard: Today at a glance, fitness (sets, progressive overload, muscle
groups, bodyweight), Google Calendar and Tasks, Gmail, habits, goals with check-ins, journal,
books, Pinterest mood boards, Substack and Spotify, money from the finance app, and a 7am email.

It works like the finance app: a private website on Vercel that only your Google account can open.

## How it's built (in a few words)
- **Website:** Next.js (pages in `app/(app)/`), hosted on **Vercel** (the service that runs the site).
- **Data:** a **Neon Postgres** database (online storage). Tables are created automatically.
- **Google:** Calendar, Tasks and Gmail through your Google sign-in (`lib/google.ts`).
- **Daily email:** Vercel runs `/api/cron/daily` every morning; **Resend** sends it (same as the finance app).
- **iPhone Shortcuts:** send Apple Health numbers and texts to `/api/ingest`; weights typed on the
  site go back to Apple Health from `/api/health/to-apple`.
- **Muse or Claude:** can connect to `/api/mcp` (a private connector) with `MCP_KEY`.
- Checks: `npm test` (fitness maths, dates, nudges) and `npm run build`.

## Setup, one step at a time
1. **Vercel:** Add New → Project → import the `dashboard` repository → Deploy.
2. **Database:** in the new Vercel project, Storage → Create/Connect → Neon → Connect. This adds `DATABASE_URL`.
3. **Google Cloud** (the same project as the finance app is fine):
   - APIs & Services → Library: enable **Google Calendar API**, **Google Tasks API** and **Gmail API**.
   - OAuth consent screen → Audience: set publishing status to **In production**. (In "Testing",
     Google signs you out of Calendar/Tasks every 7 days.) You'll see an "unverified app" screen once
     when you sign in: that's expected for a private app. Click Advanced → Continue.
   - Credentials → Create OAuth client ID → Web application. Authorised redirect URI:
     `https://YOUR-DASHBOARD-ADDRESS/api/auth/callback/google`.
4. **Vercel → Settings → Environment Variables** (names are in `.env.example`):
   `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL`, `AUTH_URL` (your dashboard
   address), `INGEST_KEY`, `CRON_SECRET`, `RESEND_API_KEY`. Optional: `ANTHROPIC_API_KEY`, `MCP_KEY`,
   `PINTEREST_TOKEN`, `FINANCE_SUMMARY_KEY`.
5. **Redeploy**, open the site and sign in with Google.

### Later, when you want them
- **Pinterest:** create an app at developers.pinterest.com (Trial access is enough to read your
  boards), generate an access token with `boards:read` and `pins:read`, and add it as `PINTEREST_TOKEN`.
  Make a board called "Theme · Q1" (Q2, Q3, Q4) to set that quarter's colours.
- **Money card:** merge the finance app's "dashboard summary" change, then put the same long random
  string in the finance app as `DASHBOARD_KEY` and here as `FINANCE_SUMMARY_KEY`.
- **Email-in:** nothing to set up. Email anything to your address with `+dashboard` before the @.

## iPhone Shortcuts
Every request uses the header `Authorization: Bearer YOUR_INGEST_KEY` and `Content-Type: application/json`.

**Health ⇄ dashboard** (Shortcuts → Automation → Time of Day, 9pm, Run Immediately):
1. Find Health Samples: Weight, sort by start date, latest, limit 1.
2. Get Contents of URL: POST `https://YOUR-DASHBOARD/api/ingest`, JSON `{"type":"weight","kg": <Weight value>}`.
3. Find Health Samples: Dietary Energy, today → Calculate Statistics: Sum. (Same for Protein and Steps.)
4. Get Contents of URL: POST `/api/ingest`, JSON `{"type":"health","calories":…,"protein":…,"steps":…}`.
5. Get Contents of URL: GET `/api/health/to-apple` → Get Dictionary Value `weights` →
   Repeat with Each → Log Health Sample: Weight, value `kg`, date `day`.

MyFitnessPal writes your food to Apple Health, so step 3 picks it up.

**Texts in** (Automation → Message → from chosen people, or containing a word like "dash"):
Get Contents of URL: POST `/api/ingest`, JSON `{"type":"text","from": <Sender>,"body": <Message>}`.
A Share Sheet shortcut with `{"type":"note","body": <Shortcut Input>}` works for anything else.

## Muse or Claude
Add a custom connector pointing at `https://YOUR-DASHBOARD/api/mcp` with the header
`Authorization: Bearer YOUR_MCP_KEY`. It can read your day, add tasks and notes, log habits and weight.
