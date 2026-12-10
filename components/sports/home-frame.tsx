import Image from "next/image";
import type { ReactNode } from "react";
import { BrowseBrand } from "./browse-progress";

export default function HomeFrame({
  actions,
  children,
}: {
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-8 pt-4">
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-4xl font-bold text-foreground flex items-center gap-3">
          <Image src="/favicon.ico" alt="NTCBC" width={36} height={36} className="rounded-sm" />
          <BrowseBrand />
        </h1>
        <div className="flex items-center gap-2 self-end sm:self-auto">{actions}</div>
      </div>
      <p className="text-sm text-muted-foreground">
        Sign up for North Toronto Chinese Baptist Church&apos;s (NTCBC) events! Our ministries and
        activities build community and share the gospel. Everyone is welcome regardless of faith
        background or for sports - skill level. Come join us for great vibes and fellowship!
      </p>
      {children}
    </div>
  );
}
