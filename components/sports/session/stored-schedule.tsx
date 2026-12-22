"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  useTransition,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccessLevel, Role } from "@/config/config-resolver";
import {
  nextSignupOpening,
  savedSchedule,
  scheduleKey,
  type SavedSchedule,
} from "@/lib/schedule-snapshot";
import { readSchedule, writeSchedule } from "@/lib/sport-storage";
import { getTodayInSportTimezone } from "@/lib/timezone";
import { BlankNavigation, BrowsePending } from "../browse-progress";
import SessionScreen from "./session-screen";
import { sessionSummary } from "@/lib/session-summary";
import SchedulePageView, { type ScheduleQuery } from "./schedule-page-view";
import { emptySignupPreview } from "../signup/signup-summary-header";

export function StoredSignupCounts({
  storageKey,
  id,
  role,
}: {
  storageKey: string;
  id: string;
  role: SavedSchedule["role"];
}) {
  const stored = useStoredSchedule(storageKey);
  const card =
    stored?.role === role &&
    stored.cards.find((card) => card.id === id && card.date >= getTodayInSportTimezone());
  return card ? emptySignupPreview(card) : null;
}

// Browser timeouts only support signed 32-bit delays, even for distant signup dates.
function onOpening(expiresAt: number | null, expire: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  function check() {
    if (expiresAt === null) return;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) expire();
    else timer = setTimeout(check, Math.min(remaining, 2_147_483_647));
  }
  check();
  return () => clearTimeout(timer);
}

export function SaveSchedule({
  storageKey,
  snapshot,
}: {
  storageKey: string;
  snapshot: SavedSchedule;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useLayoutEffect(() => {
    writeSchedule(storageKey, JSON.stringify(snapshot));
    return onOpening(snapshot.expiresAt, () => startTransition(() => router.refresh()));
  }, [storageKey, snapshot, router]);
  return pending ? <BrowsePending /> : null;
}

function useStoredSchedule(storageKey: string, live?: SavedSchedule) {
  const [stored, setStored] = useState<SavedSchedule>();
  useLayoutEffect(() => {
    try {
      const raw = live ? null : readSchedule(storageKey);
      const snapshot: SavedSchedule | undefined =
        live ?? (raw ? savedSchedule.parse(JSON.parse(raw)) : undefined);
      if (!snapshot) {
        setStored(undefined);
        return;
      }
      let cancel: (() => void) | undefined;
      const restore = () => {
        const now = Date.now();
        const opening = snapshot.expiresAt;
        if (opening === null || now < opening) setStored(snapshot);
        else
          setStored({
            ...snapshot,
            cards: snapshot.cards.map((card) => {
              const opens = Date.parse(card.signup_open);
              return opens >= opening && opens <= now ? { ...card, countStale: true } : card;
            }),
          });
        if (opening !== null) cancel = onOpening(nextSignupOpening(snapshot.cards, now), restore);
      };
      restore();
      return () => cancel?.();
    } catch (error) {
      console.warn("Could not restore schedule preview", error);
    }
  }, [storageKey, live]);
  return stored;
}

function visibleCards(
  stored: SavedSchedule,
  sport: string,
  { role, tabs }: Pick<SavedSchedule, "role" | "tabs">,
) {
  const today = getTodayInSportTimezone();
  return stored.cards.flatMap((session) => {
    const tab = tabs.find((t) => t.value === session.session_type);
    if (
      !tab ||
      role < tab.permissions[AccessLevel.overview] ||
      session.sport !== sport ||
      session.date < today
    )
      return [];
    return [{ session, tab }];
  });
}

export function StoredSessionCard({
  sport,
  id,
  userId,
}: {
  sport: string;
  id: string;
  userId: string | null;
}) {
  const stored = useStoredSchedule(scheduleKey(sport, userId));
  const card =
    stored && visibleCards(stored, sport, stored).find(({ session }) => session.id === id);
  if (!stored || !card || stored.role < card.tab.permissions.view) return <BrowsePending />;
  return (
    <SessionScreen
      summary={sessionSummary(card.session, card.tab, stored.sportLabel, stored.organizers)}
    >
      {userId &&
        stored.role >= Role.user &&
        stored.role >= card.tab.permissions.signup &&
        emptySignupPreview(card.session)}
      <BrowsePending />
    </SessionScreen>
  );
}

export function StoredSchedule({
  sport,
  userId,
  destinationSearch,
  onSelectTab,
  live,
  inline = false,
}: {
  sport: string;
  userId: string | null;
  destinationSearch?: string;
  onSelectTab?: (value: string) => void;
  live?: { snapshot: SavedSchedule; query: ScheduleQuery };
  /** The route's own render, which the navigation surface is about to replace. */
  inline?: boolean;
}) {
  const stored = useStoredSchedule(scheduleKey(sport, userId), live?.snapshot);
  const routeParams = useSearchParams();
  const params =
    destinationSearch === undefined ? routeParams : new URLSearchParams(destinationSearch);
  const snapshot = stored ?? live?.snapshot;
  if (!snapshot || snapshot.userId !== userId) return <BlankNavigation />;
  // The page always comes from the address: the schedule rewrites `?page=`
  // and `?tab=` without a navigation, so the server's copy of the query can be
  // behind it. The page is only meant for the tab the address names.
  const page = params.get("page") ?? undefined;
  return (
    <>
      {!live && <BrowsePending />}
      <SchedulePageView
        sport={sport}
        live={!!live}
        snapshot={snapshot}
        settled={!inline && !onSelectTab}
        query={
          live
            ? { ...live.query, page, addressTab: params.get("tab") ?? undefined }
            : {
                tab: params.get("tab") ?? undefined,
                session: params.get("session") ?? undefined,
                highlight: params.get("highlight") ?? undefined,
                page,
              }
        }
        onSelectTab={onSelectTab}
      />
    </>
  );
}

type ScheduleFrame = {
  sport: string;
  userId: string | null;
  live?: { snapshot: SavedSchedule; query: ScheduleQuery };
};
export const ScheduleFrameContext = createContext<Dispatch<
  SetStateAction<ScheduleFrame | null>
> | null>(null);

// The server renders inline; after hydration the route supplies data to the existing navigation surface.
export function ScheduleRoute(frame: ScheduleFrame) {
  const publish = useContext(ScheduleFrameContext);
  const [attached, setAttached] = useState(false);
  useLayoutEffect(() => {
    if (!publish) return;
    publish(frame);
    setAttached(true);
    return () => publish((current) => (current === frame ? null : current));
  }, [publish, frame]);
  if (attached) return null;
  // With a navigation surface, this inline render lasts until the surface
  // takes over, so it is a stand-in and leaves the settling to the surface.
  return frame.live ? (
    <SchedulePageView sport={frame.sport} {...frame.live} live settled={!publish} />
  ) : (
    <StoredSchedule sport={frame.sport} userId={frame.userId} inline={!!publish} />
  );
}
