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
import { BrowsePending } from "./browse-progress";
import SportCatalog from "./public-sport-catalog";
import { SessionPreviewProvider } from "./session/session-preview";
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
const PendingPath = createContext<string | null>(null);

export function RouteNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [destination, setDestination] = useState<{ url: URL; viewer?: string | null } | null>(null);
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (url: URL, viewer?: string | null) => {
      setDestination({ url, viewer });
      startTransition(() => router.push(url.pathname + url.search + url.hash));
    },
    [router],
  );
  const preview = pending ? destination : null;
  const sport = preview && /^\/([^/]+)\/?$/.exec(preview.url.pathname)?.[1];
  return (
    <NavigateContext.Provider value={navigate}>
      {preview && (
        <PendingPath.Provider value={preview.url.pathname}>
          <ViewerContext.Provider value={preview.viewer}>
            {preview.url.pathname === "/" ? (
              <SportCatalog navigationPreview signedIn={!!preview.viewer} />
            ) : sport && sport !== "changelog" && preview.viewer !== undefined ? (
              <SessionPreviewProvider
                key={scheduleKey(sport, preview.viewer)}
                sport={sport}
                userId={preview.viewer}
              >
                <StoredSchedule
                  storageKey={scheduleKey(sport, preview.viewer)}
                  sport={sport}
                  destinationSearch={preview.url.search}
                  onSelectTab={(value) => {
                    const target = new URL(preview.url);
                    target.searchParams.set("tab", value);
                    target.searchParams.delete("highlight");
                    navigate(target, preview.viewer);
                  }}
                />
              </SessionPreviewProvider>
            ) : (
              <BrowsePending />
            )}
          </ViewerContext.Provider>
        </PendingPath.Provider>
      )}
      <div hidden={!!preview}>{children}</div>
    </NavigateContext.Provider>
  );
}

export function RouteLink({ href, onNavigate, ...props }: ComponentProps<typeof Link>) {
  const navigate = useContext(NavigateContext);
  const viewer = useContext(ViewerContext);
  const pendingPath = useContext(PendingPath);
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
          target.pathname === (pendingPath ?? window.location.pathname)
        )
          return;
        event.preventDefault();
        navigate(target, viewer);
      }}
    />
  );
}
