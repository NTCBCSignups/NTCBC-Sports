export const PUBLIC_CATALOG_KEY = "public-sport-catalog:v1";
export const LOGOUT_EPOCH_KEY = "ntcbc:logout-epoch";
export const SPORT_DRAFT_PREFIX = "configurator:";
export const SESSION_DETAIL_PREFIX = "ntcbc:session-detail:";
const SCHEDULE_PREFIX = "ntcbc:schedule:v1:";

export function scheduleScopePrefix(sport: string, userId: string | null) {
  return SCHEDULE_PREFIX + JSON.stringify([sport, userId]) + ":";
}

export function forgetStoredSchedule(sport: string, userId: string | null) {
  try {
    removeMatching(localStorage, [scheduleScopePrefix(sport, userId)]);
  } catch (error) {
    console.warn("Could not invalidate schedule preview", error);
  }
}

function removeMatching(storage: Storage, prefixes: string[]) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key && prefixes.some((prefix) => key.startsWith(prefix))) storage.removeItem(key);
  }
}

export function purgeSportStorage() {
  try {
    removeMatching(localStorage, [
      "public-sport-catalog:",
      SPORT_DRAFT_PREFIX,
      SESSION_DETAIL_PREFIX,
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
