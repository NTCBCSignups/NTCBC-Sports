"use client";

import type { ReactNode } from "react";
import { CalendarDays, Clock, MapPin, UserStar } from "lucide-react";
import CountdownTimer from "./countdown-timer";
import LocalTimestamp from "../local-timestamp";
import { isSignupOpen } from "@/lib/signup-capacity";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { SessionSummary } from "@/lib/session-summary";

export default function SessionScreen({
  summary,
  navActions,
  management,
  facilitator,
  children,
}: {
  summary: SessionSummary;
  navActions?: ReactNode;
  management?: ReactNode;
  facilitator?: ReactNode;
  children: ReactNode;
}) {
  const location = (
    <>
      {summary.location}
      {summary.location_address && (
        <>
          <br />
          {summary.location_address}
        </>
      )}
    </>
  );
  const mapsLink = summary.location_maps_link;
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav
        items={[
          { label: "NTCBC", href: "/" },
          { label: summary.sportLabel, href: `/${summary.sport}`, schedule: true },
        ]}
        current={summary.title}
        actions={navActions}
      />
      <div className="space-y-6">
        <div className="space-y-2">
          <Badge
            variant="outline"
            className={cn("rounded-full border font-normal shadow-none", summary.tabClass)}
          >
            {summary.tabLabel}
          </Badge>
          <h1
            className={cn(
              "text-4xl font-bold",
              summary.cancelled ? "text-muted-foreground line-through" : "text-foreground",
            )}
          >
            {summary.title}
          </h1>
          {management}
        </div>
        {facilitator}
        <div className="flex flex-col sm:flex-row sm:gap-12 text-sm">
          <div className="space-y-2">
            {(
              [
                [
                  MapPin,
                  "Location",
                  mapsLink && /^https?:\/\//i.test(mapsLink) ? (
                    <a
                      href={mapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      {location}
                    </a>
                  ) : (
                    location
                  ),
                ],
                [CalendarDays, "Date", summary.date],
                [Clock, "Time", summary.time],
              ] as const
            ).map(([Icon, label, value]) => (
              <div key={label} className="flex items-start gap-2">
                <Icon className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">{label}</span>
                  <span className="text-muted-foreground">{value}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-2 mt-2 sm:mt-0">
            {summary.organizers && (
              <div className="flex items-start gap-2">
                <UserStar className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">Leaders</span>
                  <span className="text-muted-foreground">{summary.organizers}</span>
                </div>
              </div>
            )}
            {summary.signup_open && summary.signup_close && (
              <>
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                  <div className="flex flex-col">
                    <span className="font-medium text-foreground">Sign-ups open from</span>
                    <span className="text-muted-foreground">
                      <LocalTimestamp date={summary.signup_open} weekday="long" />
                      <br />
                      <LocalTimestamp date={summary.signup_close} weekday="long" />
                    </span>
                  </div>
                </div>
                <CountdownTimer
                  openTime={summary.signup_open}
                  closeTime={summary.signup_close}
                  isFormOpen={
                    !summary.cancelled &&
                    isSignupOpen({
                      signup_open: summary.signup_open,
                      signup_close: summary.signup_close,
                    })
                  }
                />
              </>
            )}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
