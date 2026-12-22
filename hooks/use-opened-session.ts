import { useMemo, useSyncExternalStore } from "react";
import {
  parseOpenedSession,
  readOpenedSession,
  subscribeOpenedSession,
  type OpenedSession,
} from "@/lib/sport-storage";

/**
 * The session this browser tab last opened from the sport's schedule, or null.
 *
 * Read during render, so every schedule on screen agrees on it without relying
 * on the order effects run in. It is null on the server and while the server's
 * HTML hydrates (the server cannot see it), and appears on the next render.
 */
export function useOpenedSession(sport: string): OpenedSession | null {
  const stored = useSyncExternalStore(
    subscribeOpenedSession,
    () => readOpenedSession(sport),
    () => null,
  );
  return useMemo(() => parseOpenedSession(stored), [stored]);
}
