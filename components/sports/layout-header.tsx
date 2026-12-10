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
  const home = pathname === "/";
  const width = pathname.includes("/admin")
    ? "max-w-6xl"
    : pathname === "/changelog"
      ? "max-w-2xl"
      : "max-w-4xl";

  return (
    <header
      className={`${width} mx-auto relative z-10 flex ${home ? "mb-8 pt-4 flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between" : "mb-6 min-h-8 items-center justify-between"}`}
    >
      <div role={home ? "heading" : undefined} aria-level={home ? 1 : undefined}>
        <RouteLink
          href="/"
          className={
            home
              ? "inline-flex items-center gap-3 text-4xl font-bold"
              : "inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          }
        >
          <Image
            src="/favicon.ico"
            alt="NTCBC"
            width={36}
            height={36}
            className={home ? "size-9 rounded-sm" : "size-[18px] rounded-sm"}
          />
          <BrowseBrand />
        </RouteLink>
      </div>
      <div className={`flex items-center gap-2 ${home ? "self-end sm:self-auto" : ""}`}>
        {children}
      </div>
    </header>
  );
}
