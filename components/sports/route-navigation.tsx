"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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

type Destination = { pathname: string; title?: string };
const NavigateContext = createContext<((href: string, destination: Destination) => void) | null>(
  null,
);

export function CurrentRouteShell() {
  return <RouteShell pathname={usePathname()} />;
}

export function RouteNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [destination, setDestination] = useState<Destination>();
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (href: string, next: Destination) => {
      setDestination(next);
      startTransition(() => router.push(href));
    },
    [router],
  );
  const showShell = pending && !!destination;
  return (
    <NavigateContext.Provider value={navigate}>
      {showShell && <RouteShell {...destination} />}
      <div hidden={showShell}>{children}</div>
    </NavigateContext.Provider>
  );
}

export function RouteLink({
  href,
  onNavigate,
  shellTitle,
  ...props
}: ComponentProps<typeof Link> & { shellTitle?: string }) {
  const navigate = useContext(NavigateContext);
  return (
    <Link
      {...props}
      href={href}
      onNavigate={(event) => {
        let handled = false;
        onNavigate?.({
          preventDefault() {
            handled = true;
            event.preventDefault();
          },
        });
        // Card previews and cached schedule returns take precedence over an empty shell.
        if (
          handled ||
          !navigate ||
          typeof href !== "string" ||
          props.replace ||
          props.scroll === false
        )
          return;
        const target = new URL(href, window.location.href);
        if (
          target.origin !== window.location.origin ||
          target.pathname === window.location.pathname
        )
          return;
        event.preventDefault();
        navigate(href, { pathname: target.pathname, title: shellTitle });
      }}
    />
  );
}
