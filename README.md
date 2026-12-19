This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Participant navigation

During in-app navigation, show the saved public catalog, the current viewer's
schedule, or the selected session preview before the route responds. Cached
sport cards and schedule tabs remain usable. If there is no preview, the page
body is visually blank until content arrives; loading is announced to screen readers.
The logo, site name, theme control and account menu live in the root layout,
outside the replaceable body. Navigation keeps them mounted rather than rebuilding
them from a second cache of account data.
Saved and live schedules use the same renderer for the action row, important notes
and waiver, access notices, tabs, cards, and explicit empty states. A cache miss
does not fabricate an empty schedule. The changelog uses bundled public entries.
This does not enable offline reloads or cache private pages for offline use.

Home, sport schedules and session details can restore saved browsing data on
document reload as well as in-app navigation. Personal statistics and admin
data are not persisted by these previews.

The home page includes the public cards for **all** sports in its initial HTML.
The server caches that projection for five minutes; saving sport settings invalidates
the home route. The versioned browser copy is a fallback if the server read fails.
Only card fields (including recurring times and caps) are in the public catalog, never session
rosters, permissions, or signup status. Signing out purges the catalog, session detail previews, sport
schedule previews, form drafts, and per-tab session history, discards in-memory pages, and clears
sport integration cookies on the signed-out request. The signed-out landing
page fetches public metadata afresh without restoring or persisting it after
logout. Theme preferences and immutable build assets are unaffected.

Sport and session cards warm their Next.js route on pointer, keyboard, or touch
intent. Session cards also start loading the session-view JavaScript at that point,
in parallel with the route rather than after its response. The same client-rendered session screen (breadcrumbs, title, location,
date and time) is used for every session. On first open it immediately renders
from the authorized card summary, without waiting for that session's route;
the server supplies fresh fields, actions and views in the background. After a visit,
signed-in viewers' resolved session views are saved unencrypted in browser storage,
scoped to the account, sport, session and role. A preview is reusable through the
session's calendar day in Toronto, never after midnight. Past sessions load live
and do not create new snapshots.
Reopening a session from its card can show its roster, counts and signup status
immediately. Once the live schedule is visible, the active tab warms its first
three sessions currently open for that viewer to sign up. It skips cached
details, reads one at a time, and cancels outstanding work on navigation.
On document reload, once the account is known, its last saved
session and roster display while the server checks access in parallel.
A changed role drops the mismatched preview; denied access redirects to the
schedule. Cached and live session details use the same page view, including
attendance responses and last-seen admin controls. Those controls can submit
immediately; server actions check the current user and permissions before writing.
The session stays mounted as fresh data replaces the preview, so a pending signup
or open confirmation is not reset. The facilitator directory loads only when
its picker or session editor opens and is never persisted. Session edits carry
the revision the editor started from. Older snapshots or databases without a
revision can still display the page, but cannot save an edit. A stale save is rejected with instructions
to reload rather than overwrite someone else's changes. Signup checks the live
window, cancellation status and capacity together in the database transaction.
After a confirmed signup change, only the affected card's status changes; its count
is withheld until a live read rather than guessed. A rejected signup keeps the
existing previews. Calendar export preferences are scoped to the viewer and sport;
the calendar feed and all mutations remain live.
Signing out removes saved browsing data. Guests can reload public session details
through the end of the session day in Toronto. Guest snapshots exclude rosters,
membership, editor data and facilitator-only devotional items.
During browsing, a small spinner next to **NTCBC Signups** indicates pending data
without putting loading text in the content. It can appear during both navigation
and a background refresh; freshness windows do not limit how long a request can take.
The public catalog has a five-minute
freshness window; schedule cards have a 30-second window. A hard reload still
requests fresh data, showing eligible device snapshots during the request.
If no roster is cached, a visible schedule count of zero can preview the
confirmed and waitlist totals for an attendance view. It says nothing about
declines and is never saved as an empty roster. The first warm session preview
also shows the saved address and map link, signup window, countdown and leaders without waiting for the roster.
Session attendance has zero restore stale time: the saved roster is a preview,
not a reason to skip the live read. On a document reload the session request
already fetches attendance; restoring a frozen browser page triggers a background
refresh instead. None of these windows grant access or change capacity.
Schedule previews persist their display model, keyed by sport and account (or
guest). A warm reload paints the viewer's last-seen schedule on hydration while
live access and data are checked. Saved and live schedules omit dates before
today in Toronto. When a signup opens, the schedule stays visible and rechecks;
the affected count is withheld until refreshed. Successful membership requests,
re-requests and dismissals update that viewer's saved banners for the sport.
Participant links save the outgoing history entry's scroll position before
rendering a preview. Home, schedules, session details, personal statistics and
the changelog share this behavior. Opening a sport from Home starts at the top,
even when the live schedule replaces a preview. Back restores the offset against the preview
when possible. If the page is too short, restoration waits for content to grow
and stops on user input. Returning directly to a parent via a breadcrumb also
preserves its query (including the schedule tab) and scroll position, even
after a session reload. Selecting a card in a pending schedule preview
supersedes the pending navigation rather than waiting for the schedule.
While a session is open, its originating schedule stays mounted but inert, with
countdowns paused. Back can reveal the existing cards rather than rebuilding
the list. Leaving that sport or changing viewers discards the retained list.
If browser storage is full, the tab can retain up to 20 schedule previews in memory.
Pages older
than 30 seconds recheck on entry, focus or reconnect; idle pages do not poll.
Signup bypasses that freshness window: the database checks live capacity and
confirms or waitlists the player, and the action revalidates the session to return
fresh attendance even if the player already signed up in another tab.

## Database Migrations

**Source of truth:** every schema change lives as a versioned file in `supabase/migrations/` and is committed to git. The remote `supabase_migrations.schema_migrations` table must always be in lockstep with that folder.

### Rules

- **DO** create every schema change as a tracked migration:

  ```bash
  supabase migration new <snake_case_name>
  # edit the generated supabase/migrations/<timestamp>_<name>.sql
  supabase db push --linked
  ```

  `supabase db push` applies the SQL **and** records the manifest row atomically. This is the only sanctioned path.

- **DO** verify alignment after any DB-touching work:

  ```bash
  supabase migration list --linked   # Local and Remote columns must match
  supabase db push --dry-run --linked # must say "Remote database is up to date"
  ```

- **DO** commit the new migration file in the same PR as any application code that depends on it.

- **DON'T** run schema-changing SQL via the Supabase web SQL editor or `psql` against production. That bypasses the manifest, and `supabase migration list` and `supabase db pull` will silently miss the change. Both tools only inspect `supabase_migrations.schema_migrations`; they do **not** diff actual schema.

- **DON'T** edit a migration file after it has been applied to any environment. If you need to change behavior, write a new migration that supersedes the old one.

- **DON'T** experiment in production. Use `supabase start` for a local Postgres or a Supabase branch DB for ad-hoc exploration; promote successful experiments by writing a real migration.

### Recovering from drift

If schema changes ever land outside the migration system (e.g. a hotfix run in the SQL editor), reconcile immediately:

1. Add a new migration file containing the SQL that was run.
2. Insert a matching row into `supabase_migrations.schema_migrations` so the CLI considers it applied (the schema is already in place — the row is purely manifest bookkeeping). Use the same `version` and `name` as the file.
3. Verify with `supabase migration list --linked` and `supabase db push --dry-run`.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
