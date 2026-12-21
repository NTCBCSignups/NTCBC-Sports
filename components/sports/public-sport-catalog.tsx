"use client";

import { useLayoutEffect, useState } from "react";
import HomeFrame from "./home-frame";
import { BlankNavigation, BrowsePending } from "./browse-progress";
import ParticipantLink from "@/components/sports/participant-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowRight, CalendarDays, Clock, Users } from "lucide-react";
import { publicCatalogSchema, type PublicCatalog } from "@/lib/public-sport-catalog";
import { cn } from "@/lib/utils";
import { LOGOUT_EPOCH_KEY, PUBLIC_CATALOG_KEY } from "@/lib/sport-storage";

export default function SportCatalog({
  current,
  refreshFailed = false,
  userId = null,
  navigationPreview = false,
}: {
  current?: PublicCatalog;
  refreshFailed?: boolean;
  userId?: string | null;
  navigationPreview?: boolean;
}) {
  const [stored, setStored] = useState<PublicCatalog>();
  useLayoutEffect(() => {
    try {
      if (!userId && localStorage.getItem(LOGOUT_EPOCH_KEY)) return;
      const storageKey = userId ? `${PUBLIC_CATALOG_KEY}:${userId}` : PUBLIC_CATALOG_KEY;
      if (current) {
        localStorage.setItem(storageKey, JSON.stringify(current));
      } else {
        const raw = localStorage.getItem(storageKey);
        if (raw) setStored(publicCatalogSchema.parse(JSON.parse(raw)));
      }
    } catch (error) {
      console.warn("Public sport catalog storage unavailable or invalid", error);
    }
  }, [current, userId]);

  const sports = current ?? stored;
  const notice = refreshFailed && (
    <p role="alert">
      Could not refresh the sport schedule.{" "}
      <Button
        variant="link"
        className="h-auto p-0 text-base underline"
        onClick={() => window.location.reload()}
      >
        Try again
      </Button>
    </p>
  );
  if (!sports?.length && navigationPreview) return <BlankNavigation />;
  if (!sports) return notice || <BrowsePending />;
  const cards = (
    <>
      {notice}
      {!current && !refreshFailed && <BrowsePending />}
      <div className="grid gap-6 md:grid-cols-2">
        {sports.map((sport) => (
          <ParticipantLink key={sport.id} href={`/${sport.id}`} className="block">
            <Card className="flex h-full flex-col overflow-hidden hover:shadow-lg transition-shadow cursor-pointer">
              <CardHeader>
                <CardTitle className="text-2xl">
                  {sport.emoji} {sport.name}
                </CardTitle>
                <CardDescription className="text-muted-foreground">{sport.type}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col flex-1 space-y-4">
                <div className="flex-1 space-y-2 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    <span>{sport.day}</span>
                  </div>
                  {sport.sessions?.map((session) => (
                    <div key={session.time} className="flex justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4" />
                        <span>{session.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4" />
                        <span>{session.playerCap} player cap</span>
                      </div>
                    </div>
                  ))}
                  {sport.description && !sport.sessions && (
                    <p className="text-muted-foreground">{sport.description}</p>
                  )}
                </div>
                <span className={cn(buttonVariants(), "w-full rounded-full has-[>svg]:px-8")}>
                  View sign-ups <ArrowRight className="w-4 h-4 shrink-0" />
                </span>
              </CardContent>
            </Card>
          </ParticipantLink>
        ))}
      </div>
    </>
  );
  return navigationPreview ? <HomeFrame>{cards}</HomeFrame> : cards;
}
