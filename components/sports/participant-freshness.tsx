"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const FRESH_MS = 30_000;

/** A full route prefetch can outlive the freshness of its signup counts. */
export default function ParticipantFreshness({ fetchedAt }: { fetchedAt: number }) {
  const router = useRouter();
  useEffect(() => {
    let lastCheck = fetchedAt;
    function check() {
      const now = Date.now();
      if (document.visibilityState === "hidden" || now - lastCheck < FRESH_MS) return;
      lastCheck = now;
      router.refresh();
    }
    check();
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [fetchedAt, router]);
  return null;
}
