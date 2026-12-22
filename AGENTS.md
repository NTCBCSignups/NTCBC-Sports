# NTCBC Sports: working agreements

Rules for anyone (human or AI) changing this codebase. The README covers setup,
architecture and the database migration workflow; this file covers how code is
written here.

## Before you push

Run the same gate CI runs. All five must pass:

```sh
npm run format:check && npm run lint && npm run typecheck && npm run knip && npm run test
```

Run `npm run build` as well after touching routing, `proxy.ts`, server
components or dependencies.

## UI: shadcn components only

Every control comes from `components/ui`. Do not hand-roll a `<button>`,
`<input>`, `<textarea>`, `<select>`, `<table>` or `<label>` in `app/` or
`components/`. ESLint fails the build if you do (`no-restricted-syntax` in
`eslint.config.mjs`). The same goes for the things lint cannot see:

| Need                         | Use                                                              |
| ---------------------------- | ---------------------------------------------------------------- |
| Loading indicator            | `Spinner`                                                        |
| "Nothing here" block         | `Empty` and its parts                                            |
| Segmented control, pill tabs | `ToggleGroup`                                                    |
| Multi-select filter          | `DropdownMenu` with `DropdownMenuCheckboxItem`                   |
| Date, time, date and time    | `DatePicker`, `TimePicker`, `DateTimePicker` (shared)            |
| Hint on an icon-only button  | `Hint` (shared), plus an `aria-label`; not the `title` attribute |
| Navigation between pages     | A `nav` of `Button`s, not `ToggleGroup` (see the settings panel) |
| Card-like box                | `Card`, not a `div` with border and background classes           |
| Paged list                   | `ListPagination` (below)                                         |
| Status pill                  | `Badge`, or the app's `StatusBadge` for signups                  |
| Modal or confirmation        | `Dialog`, `AlertDialog`                                          |

A raw element is allowed only where the shadcn component cannot work, with an
`eslint-disable-next-line` comment that says why. There is one today: the
fielding grid in `fielding-shared.tsx`.

### `components/ui` is registry output

- Files in `components/ui` are unmodified shadcn components. Do not edit them
  to restyle one screen; pass `className` at the call site instead.
- Add or refresh a component with the CLI, then format it:

  ```sh
  npx shadcn@latest add <name> --overwrite
  npx prettier --write components/ui
  ```

- A refresh overwrites the deliberate local changes below. Re-apply them, and keep
  `__tests__/ui/dialog-scroll-safety.test.ts` green:
  - `dialog.tsx` and `alert-dialog.tsx`: the content has
    `max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain`, so tall
    dialogs scroll on phones.
  - `select.tsx`: the trigger is `text-base md:text-sm`, so iOS Safari does not
    zoom on focus.
  - `popover.tsx`: exports `PopoverArrow`, used by the changelog widget.
- Composites built from several shadcn parts (`FormDialog`,
  `CollapsibleSection`, `ListPagination`, `ScrollablePills`, the date and time
  pickers, `Hint` and so on) live in `components/shared`, never in
  `components/ui`.
- Do not use native `type="date"`, `type="time"` or `type="datetime-local"`
  inputs. The shared pickers store the same string values (`YYYY-MM-DD`,
  `HH:mm`, `YYYY-MM-DDTHH:mm`); the conversions are in `lib/date-time-input.ts`.
- Radix comes from the single `radix-ui` package. Do not add
  `@radix-ui/react-*` packages.
- `cn` comes from `@/lib/utils`. Do not add `clsx` or `tailwind-merge`.
- Buttons get their pointer cursor from a base rule in `app/globals.css`. Do
  not add `cursor-pointer` to individual controls.
- Colours come from the theme tokens in `app/globals.css` (`bg-card`,
  `text-muted-foreground`, `bg-status-success` and so on). Check light, dark
  and both Sakura palettes; do not hard-code hex values in components.

## Lists are paginated

Any list that can grow without bound is paged. Use `ListPagination` from
`components/shared/list-pagination.tsx` with the helpers and page sizes in
`lib/pagination.ts`.

- Server-paged lists (anything read from the database page by page) pass
  `hrefForPage`, read `?page=` from `searchParams` and fetch with `pageRange`.
  Count first, clamp the page, then fetch the range. See `getAdminSessionsPage`
  in `lib/get-data.ts`.
- Client-paged lists (already in memory) use `usePagination` from
  `hooks/use-pagination.ts`, which holds the page, clamps it and slices the
  rows. Call its `setPage(1)` where a search, filter or sort changes. Do not
  reset on the identity of the data: a background refresh hands over new
  arrays with the same contents, and would throw the reader back to page one.
- Add new page sizes to `PAGE_SIZE` instead of inlining a number.

## Domain rules

- **Past sessions are read-only for participants.** `isPastSessionDate` in
  `lib/timezone.ts` is the only definition of "past" (the session date is
  before today in the sport timezone). Signup, cancel and decline actions
  refuse past sessions; sport admins and the session facilitator can still
  correct records. The server actions enforce it, and so do the `signups` row
  policies (`session_is_past` in the database is the same definition). The
  policies do not know facilitators, so the facilitator's correction is a
  server action that checks the session and then writes with the service role.
- **Organizers are the sport's admins.** `getSportOrganizers` in
  `lib/get-organizers.ts` lists the people with an explicit `admin` row in
  `sport_roles` for that sport. Global admins are not included unless they also
  hold that row. There is no free-text organizers setting.
- **Analytics count signups, not attendance.** There is no check-in yet, so the
  positive state is "Signed up". `ParticipationState` in
  `components/sports/statistics/compute.ts` is the one place to add attended
  and no-show states.
- **A player's group does not depend on the time range.** Regular, newcomer,
  stopped and occasional are decided by `classifyPlayers` from every session of
  the session types in view. The time range only chooses which sessions and
  players are shown. The thresholds scale with that number of sessions
  (`classificationWindows`); do not hard-code session counts.
- **The player directory is for sport admins.** Other users only ever receive
  their own signup rows from `getStatsData`.
- **Past sessions have two lists.** `/[sport]/past` is one sport's;
  `/account/past` (profile menu) spans every sport. Both render
  `PastSessionList`, and each row follows its own sport's settings and the
  user's role there.
- **A one-segment URL is a sport.** `RouteNavigation` treats `/anything` as a
  sport schedule. Put new app-level pages under an existing prefix such as
  `/account/...`, and add any new first segment to `NON_SPORT_SEGMENTS` in
  `components/sports/auth-button.tsx`.
- **The schedule view owns coming back to a session.** `SchedulePageView`
  decides which session to return to (one named in the URL, or the one last
  opened, read with `useOpenedSession`), tells the list which page to show, and
  scrolls to the card once. `lib/sport-storage.ts` is the only code that knows
  how the opened session is stored. Do not read it from an effect elsewhere.
- Shared code must not import from a sport-specific folder. Sports differ by
  configuration, not by forked components.

## Charts

- One colour per participation state, from the `--viz-*` tokens in
  `app/globals.css`. The chart and the per-player dots share them, so a colour
  always means the same thing.
- The palette is checked for colour-blind separation on the light and dark
  surfaces. If you change a value, re-check it, and never rely on colour alone:
  keep the legend, the tooltip and the table view.

## Database

Follow the README's "Database Migrations" section. In short: every schema
change is a file in `supabase/migrations/`, applied with
`supabase db push --linked`, never through the SQL editor. The linked project
is production, so ask before pushing a migration.

A query that can return more than 1,000 rows must be read with `fetchAllRows`
from `lib/supabase/fetch-all-rows.ts`, and must ask for an exact count
(`select(columns, { count: "exact" })`). PostgREST stops at its row limit
without saying so; the helper reads until it has the counted number of rows and
throws rather than return part of a result.

## Code conventions

- Conventional commit messages (`feat(scope): ...`, `fix: ...`). Pull requests
  are squash-merged.
- `console.log` is not allowed; use `console.error` or `console.warn`.
- Every `eslint-disable` needs a description.
- `knip` fails on unused files and exports. Delete dead code in the same change
  that orphans it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
