import type { ReactNode } from "react";

export default function HomeFrame({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      {/* Same title block as the sport pages: big heading, then the description. */}
      <div className="space-y-2">
        <h1 className="text-4xl font-bold text-foreground">NTCBC Signups</h1>
        <p className="text-sm text-muted-foreground">
          Sign up for North Toronto Chinese Baptist Church&apos;s (NTCBC) events! Our ministries and
          activities build community and share the gospel. Everyone is welcome regardless of faith
          background or for sports - skill level. Come join us for great vibes and fellowship!
        </p>
      </div>
      {children}
    </div>
  );
}
