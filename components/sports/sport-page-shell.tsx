import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import type { ReactNode } from "react";
import type { ResolvedSportConfig } from "@/config/config-resolver";

interface SportPageShellProps {
  config: ResolvedSportConfig;
  actions?: ReactNode;
  children: ReactNode;
}

export default function SportPageShell({ config, actions, children }: SportPageShellProps) {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav
        items={[{ label: "NTCBC", href: "/" }]}
        current={`${config.emoji} ${config.name}`}
        actions={actions}
      />

      <div className="space-y-2">
        <h1 className="text-4xl font-bold text-foreground">
          {config.emoji} {config.name}
        </h1>
        {config.description && (
          <p className="text-sm text-muted-foreground">{config.description}</p>
        )}
      </div>

      {children}
    </div>
  );
}
