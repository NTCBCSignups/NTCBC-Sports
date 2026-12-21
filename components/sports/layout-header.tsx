"use client";

import Image from "next/image";
import { RouteLink } from "./route-navigation";
import { BrowseBrand } from "./browse-progress";

export default function LayoutHeader({
  children,
  pathname,
}: {
  children: React.ReactNode;
  pathname: string;
}) {
  // The sport settings panel (/[sport]/settings) is wider than the other pages.
  const width = /^\/[^/]+\/settings\/?$/.test(pathname)
    ? "max-w-6xl"
    : pathname === "/changelog"
      ? "max-w-2xl"
      : "max-w-4xl";

  // The header is the same on every page, so the brand and the account
  // controls never move or resize when navigating. Each page has its own h1.
  return (
    <header
      className={`${width} mx-auto relative z-10 mb-6 flex min-h-8 items-center justify-between`}
    >
      <div>
        <RouteLink
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <Image
            src="/favicon.ico"
            alt="NTCBC"
            width={36}
            height={36}
            className="size-[18px] rounded-sm"
          />
          <BrowseBrand />
        </RouteLink>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}
