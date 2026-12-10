import type { ReactNode } from "react";

export default function HomeFrame({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-8">
      <p className="text-sm text-muted-foreground">
        Sign up for North Toronto Chinese Baptist Church&apos;s (NTCBC) events! Our ministries and
        activities build community and share the gospel. Everyone is welcome regardless of faith
        background or for sports - skill level. Come join us for great vibes and fellowship!
      </p>
      {children}
    </div>
  );
}
