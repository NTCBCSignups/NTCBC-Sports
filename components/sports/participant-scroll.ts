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

export function replaceParticipantUrl(url: URL | string) {
  // Next supplies its own router state when changing the URL in place.
  const { participantParent } = window.history.state ?? {};
  window.history.replaceState({ participantParent }, "", url);
}

export function useParticipantScroll(pathname: string) {
  const parent = useRef<{ path: string; search: string; to: string; y: number } | null>(null);
  const pending = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    // pushState inherits the outgoing entry's manual restoration mode.
    if (participantPage(pathname)) window.history.scrollRestoration = "auto";
    const entry = parent.current;
    parent.current = null;
    if (entry?.to !== pathname) return;
    try {
      // Keep the breadcrumb target on this entry across reloads and history traversal.
      window.history.replaceState({ ...window.history.state, participantParent: entry }, "");
    } catch (error) {
      console.warn("Could not save the participant return position", error);
    }
  }, [pathname]);

  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    parent.current = null;
  }, []);

  useLayoutEffect(() => cancel, [cancel]);

  const leave = useCallback(
    (target: URL, preview?: URL) => {
      const from = preview ?? new URL(window.location.href);
      const last = window.history.state?.participantParent;
      cancel();
      if (
        target.origin !== from.origin ||
        !participantPage(from.pathname) ||
        !participantPage(target.pathname) ||
        from.pathname === target.pathname
      )
        return;
      const y = window.scrollY;
      if (from.pathname === "/" || target.pathname.startsWith(`${from.pathname}/`)) {
        parent.current = { path: from.pathname, search: from.search, to: target.pathname, y };
      }
      // A preview hasn't committed its own history entry yet.
      if (preview) return;
      try {
        // Save before the preview can shrink the outgoing document and clamp its offset.
        window.history.replaceState({ ...window.history.state, participantScrollY: y }, "");
        window.history.scrollRestoration = "manual";
      } catch (error) {
        console.warn("Could not save the participant scroll position", error);
      }
      if (
        last?.to === from.pathname &&
        last.path === target.pathname &&
        typeof last.search === "string" &&
        typeof last.y === "number" &&
        Number.isFinite(last.y) &&
        last.y >= 0 &&
        !target.search &&
        (target.pathname === "/" || from.pathname.startsWith(`${target.pathname}/`))
      ) {
        target.search = last.search;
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
