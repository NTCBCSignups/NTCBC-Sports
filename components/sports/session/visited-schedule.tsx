"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useTransition,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import SessionFilter from "./session-filter";

type Schedule = ComponentProps<typeof SessionFilter>;
const ScheduleContext = createContext<RefObject<Schedule | null> | null>(null);
const OpenScheduleContext = createContext<((href: string) => boolean) | null>(null);

export function VisitedScheduleProvider({ children }: { children: ReactNode }) {
  const schedule = useRef<Schedule | null>(null);
  const [pending, startNavigation] = useTransition();
  const router = useRouter();
  function open(href: string) {
    if (!schedule.current || href !== `/${schedule.current.sport}`) return false;
    startNavigation(() => router.push(href));
    return true;
  }
  return (
    <ScheduleContext.Provider value={schedule}>
      <OpenScheduleContext.Provider value={open}>
        {pending && schedule.current && (
          <div className="max-w-4xl mx-auto mb-12">
            <SessionFilter {...schedule.current} />
          </div>
        )}
        <div hidden={pending && !!schedule.current}>{children}</div>
      </OpenScheduleContext.Provider>
    </ScheduleContext.Provider>
  );
}

export function ScheduleReturnLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className: string;
}) {
  const open = useContext(OpenScheduleContext);
  return (
    <Link
      href={href}
      className={className}
      onNavigate={(event) => {
        if (open?.(href)) event.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

export function ResolvedSchedule(props: Schedule) {
  const entry = useContext(ScheduleContext);
  useLayoutEffect(() => {
    if (entry) entry.current = props;
  }, [entry, props]);
  return <SessionFilter {...props} />;
}

export function ScheduleWhileLoading({ fallback }: { fallback: ReactNode }) {
  const schedule = useContext(ScheduleContext)?.current;
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  if (!schedule || path !== `/${schedule.sport}`) return fallback;
  const active =
    schedule.options.find((option) => option.value === tab)?.value ?? schedule.defaultValue;
  return <SessionFilter {...schedule} defaultValue={active} />;
}

export function useForgetSchedule() {
  const entry = useContext(ScheduleContext);
  return () => {
    if (entry) entry.current = null;
  };
}
