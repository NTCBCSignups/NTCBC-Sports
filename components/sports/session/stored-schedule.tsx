"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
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
import { PauseCountdowns } from "./countdown-timer";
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

// Reuse the exact bytes already written by SaveSchedule when a retained list reopens.
const serializedSchedules = new WeakMap<SavedSchedule, string>();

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
    const raw = JSON.stringify(snapshot);
    writeSchedule(storageKey, raw);
    serializedSchedules.set(snapshot, raw);
    return onOpening(snapshot.expiresAt, () => startTransition(() => router.refresh()));
  }, [storageKey, snapshot, router]);
  return pending ? <BrowsePending /> : null;
}

function useStoredSchedule(storageKey: string, live?: SavedSchedule, inactive = false) {
  const [stored, setStored] = useState<SavedSchedule>();
  const last = useRef<SavedSchedule | undefined>(undefined);
  useLayoutEffect(() => {
    if (inactive) return;
    try {
      const raw = live ? null : readSchedule(storageKey);
      let snapshot = live;
      if (raw) {
        const previous = last.current;
        if (previous && serializedSchedules.get(previous) === raw) snapshot = previous;
        else {
          snapshot = savedSchedule.parse(JSON.parse(raw));
          serializedSchedules.set(snapshot, raw);
        }
      }
      last.current = snapshot;
      if (!snapshot) {
        setStored(undefined);
        return;
      }
      let cancel: (() => void) | undefined;
      const restore = () => {
        const now = Date.now();
        const opening = snapshot.expiresAt;
        if (opening === null || now < opening) {
          setStored(snapshot);
        } else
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
  }, [storageKey, live, inactive]);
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
  inactive = false,
  destinationSearch,
  onSelectTab,
  historyRestore,
  live,
}: {
  sport: string;
  userId: string | null;
  inactive?: boolean;
  destinationSearch?: string;
  onSelectTab?: (value: string) => void;
  historyRestore?: boolean;
  live?: { snapshot: SavedSchedule; query: ScheduleQuery };
}) {
  const stored = useStoredSchedule(scheduleKey(sport, userId), live?.snapshot, inactive);
  const routeParams = useSearchParams();
  const params =
    destinationSearch === undefined ? routeParams : new URLSearchParams(destinationSearch);
  const snapshot = stored ?? live?.snapshot;
  if (!snapshot || snapshot.userId !== userId) return inactive ? null : <BlankNavigation />;
  return (
    <PauseCountdowns.Provider value={inactive}>
      {!live && !inactive && <BrowsePending />}
      <SchedulePageView
        sport={sport}
        live={!!live}
        snapshot={snapshot}
        query={{
          tab: params.get(inactive ? "fromTab" : "tab") ?? undefined,
          session: params.get("session") ?? undefined,
          highlight: params.get("highlight") ?? undefined,
        }}
        onSelectTab={onSelectTab}
        historyRestore={historyRestore}
      />
    </PauseCountdowns.Provider>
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
  return frame.live ? (
    <SchedulePageView sport={frame.sport} {...frame.live} live />
  ) : (
    <StoredSchedule sport={frame.sport} userId={frame.userId} />
  );
}
