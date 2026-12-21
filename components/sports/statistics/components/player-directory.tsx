"use client";

import { useMemo, useState } from "react";
import { Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ListPagination } from "@/components/shared/list-pagination";
import { PAGE_SIZE, clampPage, pageSlice } from "@/lib/pagination";
import type { SessionRow } from "@/lib/get-statistics";
import {
  CATEGORY_LABELS,
  PLAYER_CATEGORIES,
  PLAYER_SORTS,
  STATE_LABELS,
  countByCategory,
  filterAndSortPlayers,
  formatShortDate,
  type ParticipationState,
  type PlayerCategory,
  type PlayerSort,
  type PlayerSummary,
} from "../compute";
import CategoryBadge from "./category-badge";
import { SessionDots, StateDot, StateLegend, playerMeta } from "./session-dots";

/** Dots shown on a directory card; the player's dialog lists every session. */
const CARD_DOT_LIMIT = 20;

type CategoryFilter = PlayerCategory | "all";

interface PlayerDirectoryProps {
  players: PlayerSummary[];
  /** Sessions in view, oldest first. */
  sessions: SessionRow[];
  typeLabel: (type: string) => string;
  showType: boolean;
  legendStates: readonly ParticipationState[];
}

export default function PlayerDirectory({
  players,
  sessions,
  typeLabel,
  showType,
  legendStates,
}: PlayerDirectoryProps) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<PlayerSort>("signups-desc");
  const [requestedPage, setRequestedPage] = useState(1);
  const [openPlayerId, setOpenPlayerId] = useState<string | null>(null);

  // The dashboard's time range and type filters replace `sessions`, which
  // changes who is listed, so the directory goes back to its first page.
  const [listedSessions, setListedSessions] = useState(sessions);
  if (listedSessions !== sessions) {
    setListedSessions(sessions);
    setRequestedPage(1);
  }

  const counts = useMemo(() => countByCategory(players), [players]);
  const matches = useMemo(
    () => filterAndSortPlayers(players, { category, query, sort }),
    [players, category, query, sort],
  );

  // Clamped on read, so a filter that shrinks the list can never strand the
  // view on a page that no longer exists.
  const page = clampPage(requestedPage, matches.length, PAGE_SIZE.playerDirectory);
  const visible = pageSlice(matches, page, PAGE_SIZE.playerDirectory);
  const openPlayer = players.find((p) => p.userId === openPlayerId) ?? null;

  const tabs: Array<{ value: CategoryFilter; label: string; count: number }> = [
    { value: "all", label: "All players", count: players.length },
    ...PLAYER_CATEGORIES.map((value) => ({
      value,
      label: CATEGORY_LABELS[value].group,
      count: counts[value],
    })),
  ];

  return (
    <section aria-labelledby="player-directory-heading" className="space-y-3">
      <h3 id="player-directory-heading" className="text-base font-semibold text-foreground">
        Player directory
      </h3>

      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={2}
        value={category}
        onValueChange={(next) => {
          // Radix sends "" when the active item is pressed again; keep one selected.
          if (!next) return;
          setCategory(next as CategoryFilter);
          setRequestedPage(1);
        }}
        aria-label="Filter players by group"
        className="flex-wrap"
      >
        {tabs.map((tab) => (
          <ToggleGroupItem
            key={tab.value}
            value={tab.value}
            className="rounded-full px-3 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {tab.label}
            <span className="tabular-nums opacity-70">{tab.count}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRequestedPage(1);
            }}
            placeholder="Search players"
            aria-label="Search players"
            className="pl-9"
          />
        </div>
        <Select
          value={sort}
          onValueChange={(next) => {
            setSort(next as PlayerSort);
            setRequestedPage(1);
          }}
        >
          <SelectTrigger aria-label="Sort players" className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLAYER_SORTS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <StateLegend states={legendStates} />
        {sessions.length > CARD_DOT_LIMIT && (
          <p className="text-xs text-muted-foreground">
            Dots show the latest {CARD_DOT_LIMIT} sessions
          </p>
        )}
      </div>

      {visible.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>No players found</EmptyTitle>
            <EmptyDescription>
              {players.length === 0
                ? "Nobody has responded to a session in this period yet."
                : "Try a different search or group."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {visible.map((player) => (
            <li key={player.userId}>
              <Button
                variant="outline"
                onClick={() => setOpenPlayerId(player.userId)}
                aria-label={`${player.name}: ${CATEGORY_LABELS[player.category].badge}, ${playerMeta(player, sessions.length)}. Show sessions`}
                className="h-auto w-full flex-col items-stretch gap-2 rounded-lg p-3 text-left font-normal whitespace-normal"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {player.name}
                  </span>
                  <CategoryBadge category={player.category} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {playerMeta(player, sessions.length)}
                </span>
                <SessionDots
                  sessions={sessions}
                  states={player.states}
                  limit={CARD_DOT_LIMIT}
                  typeLabel={typeLabel}
                  showType={showType}
                />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        page={page}
        total={matches.length}
        pageSize={PAGE_SIZE.playerDirectory}
        itemLabel="players"
        label="Player directory pages"
        onPageChange={setRequestedPage}
      />

      <Dialog open={openPlayer !== null} onOpenChange={(open) => !open && setOpenPlayerId(null)}>
        {openPlayer && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
                {openPlayer.name}
                <CategoryBadge category={openPlayer.category} />
              </DialogTitle>
              <DialogDescription>{playerMeta(openPlayer, sessions.length)}</DialogDescription>
            </DialogHeader>
            {/* Keyed by player, so each one opens on their newest sessions. */}
            <PlayerSessions
              key={openPlayer.userId}
              sessions={sessions}
              states={openPlayer.states}
              typeLabel={typeLabel}
              showType={showType}
            />
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

/** Every session in view for one player, newest first, a page at a time. */
function PlayerSessions({
  sessions,
  states,
  typeLabel,
  showType,
}: {
  /** Sessions in view, oldest first; `states` lines up with it. */
  sessions: SessionRow[];
  states: ParticipationState[];
  typeLabel: (type: string) => string;
  showType: boolean;
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const newestFirst = useMemo(
    () => sessions.map((session, i) => ({ session, state: states[i] ?? "none" })).reverse(),
    [sessions, states],
  );
  const page = clampPage(requestedPage, newestFirst.length, PAGE_SIZE.statsSessions);

  return (
    <div className="space-y-3">
      <ul className="divide-y text-sm">
        {pageSlice(newestFirst, page, PAGE_SIZE.statsSessions).map(({ session, state }) => (
          <li key={session.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="font-medium">{formatShortDate(session.date, true)}</span>
              {showType && (
                <span className="text-muted-foreground">
                  {" · "}
                  {typeLabel(session.sessionType)}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
              <StateDot state={state} />
              {STATE_LABELS[state]}
            </span>
          </li>
        ))}
      </ul>
      {/* Stacked at every width: the dialog is too narrow for one row. */}
      <ListPagination
        page={page}
        total={newestFirst.length}
        pageSize={PAGE_SIZE.statsSessions}
        itemLabel="sessions"
        label="Player sessions pages"
        onPageChange={setRequestedPage}
        className="sm:flex-col"
      />
    </div>
  );
}
