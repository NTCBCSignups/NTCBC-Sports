"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { RouteShell } from "./route-shell";
import { StoredSchedule } from "./session/stored-schedule";
import { scheduleKey } from "@/lib/schedule-snapshot";

const ViewerContext = createContext<string | null | undefined>(undefined);
export function ScheduleViewer({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  return <ViewerContext.Provider value={userId}>{children}</ViewerContext.Provider>;
}
const NavigateContext = createContext<((url: URL, viewer?: string | null) => void) | null>(null);

export function RouteNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [destination, setDestination] = useState<ReactNode>(null);
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (url: URL, viewer?: string | null) => {
      const shell = <RouteShell pathname={url.pathname} />;
      const sport = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1];
      setDestination(
        sport && sport !== "changelog" && viewer !== undefined ? (
          <StoredSchedule
            key={scheduleKey(sport, viewer)}
            storageKey={scheduleKey(sport, viewer)}
            sport={sport}
            destinationSearch={url.search}
            fallback={shell}
          />
        ) : (
          shell
        ),
      );
      startTransition(() => router.push(url.pathname + url.search + url.hash));
    },
    [router],
  );
  const showShell = pending && !!destination;
  return (
    <NavigateContext.Provider value={navigate}>
      {showShell && destination}
      <div hidden={showShell}>{children}</div>
    </NavigateContext.Provider>
  );
}

export function RouteLink({ href, onNavigate, ...props }: ComponentProps<typeof Link>) {
  const navigate = useContext(NavigateContext);
  const viewer = useContext(ViewerContext);
  return (
    <Link
      {...props}
      href={href}
      onNavigate={(event) => {
        if (onNavigate) return onNavigate(event);
        if (!navigate || typeof href !== "string" || props.replace || props.scroll === false)
          return;
        const target = new URL(href, window.location.href);
        if (
          target.origin !== window.location.origin ||
          target.pathname === window.location.pathname
        )
          return;
        event.preventDefault();
        navigate(target, viewer);
      }}
    />
  );
}
