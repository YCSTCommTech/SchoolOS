# SchoolOS

One app for York County School of Technology: classes, schoolwork, hall passes, Intervisory,
counselors, groups, after-school activities, and family messages, in English and Spanish.

Built with React, TypeScript, and Vite. The database is Supabase (Postgres), and every rule about
who can see or change what lives in the database itself (`supabase/schema.sql`), not in the pages.

## Where things stand (version 0.1)

The app runs in **preview mode**: the whole database lives in your browser, filled with invented
people. Nothing real is connected yet. Features that need a connection show **Coming soon!** in the app.

| Works now, in preview | Coming soon |
|---|---|
| Passes, door kiosk, Intervisory, keep-apart, pass hold, 30-minute clock | Connecting the app to the live Supabase database |
| Bell schedules (all nine York Tech schedules) and day changes | Microsoft school sign-in (IT registers SchoolOS in Entra ID) |
| Classes, stream, assignments, turn-in receipts, check-ins, skills | Family sign-in by email link |
| Groups, after school, counselor appointments, family messages | Skyward sync through OneRoster (needs the license and a key) |
| Pass history, CSV export, privacy page, English and Spanish | Email and phone notifications, daily digest, muting |
| | File uploads, kiosk ID card or PIN, shared assignment library |

## Where it's hosted

Every push to `main` builds the app and publishes it to GitHub Pages
(`.github/workflows/deploy.yml`). The repo is public, so never commit keys, passwords,
`.env` files, or real student information.

## Run it

```
npm install
npm run dev        # open the address it prints
npm run build      # checks Spanish, type-checks, builds to dist/
```

In preview mode, the gray bar at the top lets you move the clock (class time, Intervisory),
switch people, and reset the sample data.

## The database

`supabase/schema.sql` is the whole database: tables, the pass and kiosk rules, and row level
security for every role. Run it once in the SQL editor of a **new, empty** Supabase project.

Tested rules include: parents never see passes or check-in text; teachers never see why a student
asked to meet a counselor; students can't see keep-apart pairs or approve their own passes; the kiosk
only accepts students who are in that room's class right now.

To test the rules locally (needs Postgres 16 running on `/tmp/pg`, port 5544):

```
cd supabase/tests && ./run.sh
```

After it's live, schedule the privacy cleanup (restroom records older than 30 days) with pg_cron:

```sql
select cron.schedule('purge-old-passes', '0 3 * * *', $$select purge_old_passes()$$);
```

## Rules for working on this

- Only the **public anon key** goes in `.env.local`. Never commit `.env*` files, the service role key, or the Skyward key.
- No real student data until administration and IT sign off and the school has a student data agreement.
- All interface text goes through `t()`. `npm run build` fails if a Spanish translation is missing (add it to `scripts/es.txt`, then regenerate `src/lib/es.ts`).
- Keep the York Tech colors: Spartan Green `#00954C`, Forest Green `#095641`, Silver `#807F83`.

## Layout

```
supabase/schema.sql      the database and its access rules
supabase/tests/          access-rule tests for local Postgres
src/data/api.ts          every read and write; mirrors the database functions
src/data/store.ts        preview-mode storage (replaced by Supabase when live)
src/data/seed.ts         invented sample people
src/lib/time.ts          bell schedules and the school clock
src/lib/i18n.ts, es.ts   English and Spanish
src/pages/               one file per role, plus shared pages
```
