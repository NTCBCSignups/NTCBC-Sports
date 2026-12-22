export const PUBLIC_CATALOG_KEY = "public-sport-catalog:v2";
export const LOGOUT_EPOCH_KEY = "ntcbc:logout-epoch";
export const SPORT_DRAFT_PREFIX = "configurator:";
export const SESSION_DETAIL_PREFIX = "ntcbc:session-detail:";
export const CALENDAR_PREFS_PREFIX = "ntcbc:calendar-prefs:";
const SCHEDULE_PREFIX = "ntcbc:schedule:v1:";
const OPENED_SESSION_PREFIX = "last-session:";
const scheduleMemory = new Map<string, string>();

export function writeSchedule(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    scheduleMemory.delete(key);
  } catch (error) {
    console.warn("Could not persist schedule; keeping it in memory", error);
    scheduleMemory.delete(key);
    scheduleMemory.set(key, value);
    const oldest = scheduleMemory.keys().next();
    if (scheduleMemory.size > 20 && !oldest.done) scheduleMemory.delete(oldest.value);
  }
}

export function readSchedule(key: string) {
  return scheduleMemory.get(key) ?? localStorage.getItem(key);
}

/** The session a user opened from a schedule, and the tab they opened it from. */
export interface OpenedSession {
  sessionId: string;
  tab: string;
}

const openedSessionListeners = new Set<() => void>();
const openedSessionChanged = () => openedSessionListeners.forEach((listener) => listener());

/** For `useSyncExternalStore`: called when an opened session is remembered or forgotten. */
export function subscribeOpenedSession(listener: () => void) {
  openedSessionListeners.add(listener);
  return () => void openedSessionListeners.delete(listener);
}

/**
 * Remembers the session being opened, so the schedule can come back to its
 * page and card. Kept for this browser tab only.
 */
export function rememberOpenedSession(sport: string, opened: OpenedSession) {
  try {
    sessionStorage.setItem(OPENED_SESSION_PREFIX + sport, JSON.stringify(opened));
  } catch {
    // Without storage the schedule simply opens on its first page.
  }
  openedSessionChanged();
}

export function forgetOpenedSession(sport: string) {
  try {
    sessionStorage.removeItem(OPENED_SESSION_PREFIX + sport);
  } catch {
    // Nothing was stored.
  }
  openedSessionChanged();
}

/**
 * The stored entry as text, or null. Reading it changes nothing, so any number
 * of renders can ask. Text, not an object, so equal values compare equal.
 */
export function readOpenedSession(sport: string): string | null {
  try {
    return sessionStorage.getItem(OPENED_SESSION_PREFIX + sport);
  } catch {
    return null;
  }
}

/** Parses what `readOpenedSession` returned. Anything malformed is null. */
export function parseOpenedSession(stored: string | null): OpenedSession | null {
  if (!stored) return null;
  try {
    const { sessionId, tab } = JSON.parse(stored) as Partial<OpenedSession>;
    return typeof sessionId === "string" && typeof tab === "string" ? { sessionId, tab } : null;
  } catch {
    return null;
  }
}

export function scheduleScopePrefix(sport: string, userId: string | null) {
  return SCHEDULE_PREFIX + JSON.stringify([sport, userId]) + ":";
}

function removeMatching(storage: Storage, prefixes: string[]) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key && prefixes.some((prefix) => key.startsWith(prefix))) storage.removeItem(key);
  }
}

export function purgeSportStorage() {
  scheduleMemory.clear();
  try {
    removeMatching(localStorage, [
      "public-sport-catalog:",
      SPORT_DRAFT_PREFIX,
      SESSION_DETAIL_PREFIX,
      CALENDAR_PREFS_PREFIX,
      SCHEDULE_PREFIX,
    ]);
  } finally {
    removeMatching(sessionStorage, [OPENED_SESSION_PREFIX]);
  }
}

/** Catch up a suspended tab, or one that had not hydrated when another tab signed out. */
export function syncTabLogout(epoch: string | null) {
  if (epoch && sessionStorage.getItem(LOGOUT_EPOCH_KEY) !== epoch) {
    removeMatching(sessionStorage, [OPENED_SESSION_PREFIX]);
    sessionStorage.setItem(LOGOUT_EPOCH_KEY, epoch);
  }
}

let leaving = false;
export function finishSportLogout() {
  if (leaving) return;
  leaving = true;
  try {
    purgeSportStorage();
    localStorage.setItem(LOGOUT_EPOCH_KEY, crypto.randomUUID());
  } catch (error) {
    console.error("Could not clear sport storage on sign-out", error);
  } finally {
    window.location.replace("/");
  }
}
