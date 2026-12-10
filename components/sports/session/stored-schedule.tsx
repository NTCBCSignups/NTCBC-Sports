"use client";

import { useLayoutEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccessLevel, Role } from "@/config/config-resolver";
import { savedSchedule, scheduleKey, type SavedSchedule } from "@/lib/schedule-snapshot";
import { getTodayInSportTimezone } from "@/lib/timezone";
import { BlankNavigation, BrowsePending } from "../browse-progress";
import SessionScreen from "./session-screen";
import { sessionSummary } from "@/lib/session-summary";
import SchedulePageView from "./schedule-page-view";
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
    try {
      if (snapshot.expiresAt === null || Date.now() < snapshot.expiresAt) {
        localStorage.setItem(storageKey, JSON.stringify(snapshot));
      }
    } catch (error) {
      console.warn("Could not save schedule preview", error);
    }
    return onOpening(snapshot.expiresAt, () => startTransition(() => router.refresh()));
  }, [storageKey, snapshot, router]);
  return pending ? <BrowsePending /> : null;
}

function useStoredSchedule(storageKey: string) {
  const [stored, setStored] = useState<SavedSchedule>();
  useLayoutEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const snapshot = savedSchedule.parse(JSON.parse(raw));
      setStored(snapshot);
      return onOpening(snapshot.expiresAt, () => {
        setStored(undefined);
        // A live response in another tab may already have replaced this snapshot.
        try {
          if (localStorage.getItem(storageKey) === raw) localStorage.removeItem(storageKey);
        } catch (error) {
          console.warn("Could not remove expired schedule preview", error);
        }
      });
    } catch (error) {
      console.warn("Could not restore schedule preview", error);
    }
  }, [storageKey]);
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
}: {
  sport: string;
  userId: string | null;
  destinationSearch?: string;
  onSelectTab?: (value: string) => void;
}) {
  const stored = useStoredSchedule(scheduleKey(sport, userId));
  const routeParams = useSearchParams();
  const params =
    destinationSearch === undefined ? routeParams : new URLSearchParams(destinationSearch);
  if (!stored || stored.userId !== userId) return <BlankNavigation />;
  return (
    <>
      <BrowsePending />
      <SchedulePageView
        sport={sport}
        snapshot={stored}
        query={{
          tab: params.get("tab") ?? undefined,
          session: params.get("session") ?? undefined,
          highlight: params.get("highlight") ?? undefined,
        }}
        onSelectTab={onSelectTab}
      />
    </>
  );
}
