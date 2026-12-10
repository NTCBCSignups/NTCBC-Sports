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

const NavigateContext = createContext<((url: URL) => void) | null>(null);

export function RouteNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [destination, setDestination] = useState("");
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (url: URL) => {
      setDestination(url.pathname);
      startTransition(() => router.push(url.pathname + url.search + url.hash));
    },
    [router],
  );
  const showShell = pending && !!destination;
  return (
    <NavigateContext.Provider value={navigate}>
      {showShell && <RouteShell pathname={destination} />}
      <div hidden={showShell}>{children}</div>
    </NavigateContext.Provider>
  );
}

export function RouteLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "onNavigate">) {
  const navigate = useContext(NavigateContext);
  return (
    <Link
      {...props}
      href={href}
      onNavigate={(event) => {
        if (!navigate || typeof href !== "string" || props.replace || props.scroll === false)
          return;
        const target = new URL(href, window.location.href);
        if (
          target.origin !== window.location.origin ||
          target.pathname === window.location.pathname
        )
          return;
        event.preventDefault();
        navigate(target);
      }}
    />
  );
}
