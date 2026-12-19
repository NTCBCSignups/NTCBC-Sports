"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

function participantPage(path: string) {
  return path === "/" || /^\/[^/]+(?:\/stats|\/session\/[^/]+)?\/?$/.test(path);
}

export function participantScrollY(state: unknown) {
  if (!state || typeof state !== "object" || !("participantScrollY" in state)) return;
  const y = state.participantScrollY;
  if (typeof y === "number" && Number.isFinite(y) && y >= 0) return y;
}

export function useParticipantScroll(pathname: string) {
  const previous = useRef<{ from: URL; to: string; y: number } | null>(null);
  const pending = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    // pushState inherits the outgoing entry's manual restoration mode.
    if (participantPage(pathname)) window.history.scrollRestoration = "auto";
  }, [pathname]);

  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    previous.current = null;
  }, []);

  useLayoutEffect(() => cancel, [cancel]);

  const leave = useCallback(
    (target: URL) => {
      const from = new URL(window.location.href);
      const last = previous.current;
      cancel();
      if (
        target.origin !== from.origin ||
        !participantPage(from.pathname) ||
        !participantPage(target.pathname) ||
        from.pathname === target.pathname
      )
        return;
      const y = window.scrollY;
      previous.current = { from, to: target.pathname, y };
      try {
        // Save before the preview can shrink the outgoing document and clamp its offset.
        window.history.replaceState({ ...window.history.state, participantScrollY: y }, "");
        window.history.scrollRestoration = "manual";
      } catch (error) {
        console.warn("Could not save the participant scroll position", error);
      }
      if (
        last?.to === from.pathname &&
        last.from.pathname === target.pathname &&
        !target.search &&
        (target.pathname === "/" || from.pathname.startsWith(`${target.pathname}/`))
      ) {
        target.search = last.from.search;
        return last.y;
      }
    },
    [cancel],
  );

  const restore = useCallback((y: number) => {
    pending.current?.abort();
    window.scrollTo({ top: y, behavior: "instant" });
    if (window.scrollY >= y - 0.5) return;

    // A cold route (notably personal stats) may not be tall enough until it renders.
    const controller = new AbortController();
    pending.current = controller;
    const stop = () => controller.abort();
    const observer = new ResizeObserver(() => {
      if (
        controller.signal.aborted ||
        document.documentElement.scrollHeight < y + window.innerHeight
      )
        return;
      window.scrollTo({ top: y, behavior: "instant" });
      stop();
    });
    controller.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    observer.observe(document.body);
    for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      window.addEventListener(event, stop, { passive: true, signal: controller.signal });
    }
  }, []);

  return { leave, restore, cancel };
}
