export const PUBLIC_CATALOG_KEY = "public-sport-catalog:v1";
export const LOGOUT_EPOCH_KEY = "ntcbc:logout-epoch";
export const SPORT_DRAFT_PREFIX = "configurator:";
export const SESSION_DETAIL_PREFIX = "ntcbc:session-detail:";
export const CALENDAR_PREFS_PREFIX = "ntcbc:calendar-prefs:";
const SCHEDULE_PREFIX = "ntcbc:schedule:v1:";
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
    removeMatching(sessionStorage, ["last-session:"]);
  }
}

/** Catch up a suspended tab, or one that had not hydrated when another tab signed out. */
export function syncTabLogout(epoch: string | null) {
  if (epoch && sessionStorage.getItem(LOGOUT_EPOCH_KEY) !== epoch) {
    removeMatching(sessionStorage, ["last-session:"]);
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
