import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import type { ReactNode } from "react";

interface SportPageShellProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export default function SportPageShell({
  title,
  description,
  actions,
  children,
}: SportPageShellProps) {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav items={[{ label: "NTCBC", href: "/" }]} current={title} actions={actions} />

      <div className="space-y-2">
        <h1 className="text-4xl font-bold text-foreground">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>

      {children}
    </div>
  );
}
