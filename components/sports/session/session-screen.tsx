"use client";

import type { ReactNode } from "react";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { SessionSummary } from "@/lib/session-summary";

export default function SessionScreen({
  summary,
  navActions,
  management,
  facilitator,
  locationDetails,
  extraFields,
  children,
}: {
  summary: SessionSummary;
  navActions?: ReactNode;
  management?: ReactNode;
  facilitator?: ReactNode;
  locationDetails?: ReactNode;
  extraFields?: ReactNode;
  children: ReactNode;
}) {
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
                [MapPin, "Location", locationDetails ?? summary.location],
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
          {extraFields}
        </div>
      </div>
      {children}
    </div>
  );
}
