"use client";

import { useEffect, useTransition } from "react";
import { BrowsePending } from "./browse-progress";
import { useRouter } from "next/navigation";

const FRESH_MS = 30_000;

/** A full route prefetch can outlive the freshness of its signup counts. */
export default function ParticipantFreshness({
  fetchedAt,
  staleTimeMs = FRESH_MS,
  restoreStaleTimeMs = staleTimeMs,
}: {
  fetchedAt: number;
  staleTimeMs?: number;
  restoreStaleTimeMs?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    let lastCheck = fetchedAt;
    function revalidate(staleTimeMs: number) {
      const now = Date.now();
      if (document.visibilityState === "hidden" || now - lastCheck < staleTimeMs) return;
      lastCheck = now;
      startTransition(() => router.refresh());
    }
    const check = () => revalidate(staleTimeMs);
    // A real reload streams fresh server data; a browser history restore does not.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) revalidate(restoreStaleTimeMs);
    };
    check();
    window.addEventListener("pageshow", restore);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [fetchedAt, staleTimeMs, restoreStaleTimeMs, router]);
  return pending ? <BrowsePending /> : null;
}
