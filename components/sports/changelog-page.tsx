import SportPageShell from "@/components/sports/sport-page-shell";
import { CHANGELOG } from "@/config/changelog";

export default function ChangelogPage() {
  return (
    // The same shell as a sport page, so the width, breadcrumb and title line up.
    <SportPageShell title="What's New" description="Updates and improvements to NTCBC Signups.">
      <div className="space-y-6">
        {CHANGELOG.map((entry) => (
          <article key={entry.id} className="border-l-2 border-border pl-4">
            <time className="text-xs text-muted-foreground">
              {new Date(entry.date).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </time>
            <h2 className="text-base font-semibold mt-0.5">{entry.title}</h2>
            <p className="text-sm text-muted-foreground mt-1">{entry.description}</p>
          </article>
        ))}
      </div>
    </SportPageShell>
  );
}
