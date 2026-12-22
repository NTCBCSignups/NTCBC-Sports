"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { pill } from "@/lib/styles";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type LucideIcon } from "lucide-react";
import type { AdminTabMeta } from "@/config/config-resolver";
import { LoadingAdminContent } from "@/components/sports/loading-content";
import { getAdminTabIcon } from "@/components/sports/admin/admin-tab-icons";

interface SidebarTab {
  id: string;
  label: string;
  icon: LucideIcon;
}

interface AdminLayoutProps {
  pendingRequestCount: number;
  badgeTabId?: string;
  tabs: AdminTabMeta[];
  defaultTab: string;
  children: ReactNode;
}

export default function AdminLayout({
  pendingRequestCount,
  badgeTabId = "people",
  tabs,
  defaultTab,
  children,
}: AdminLayoutProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const requestedTab = searchParams.get("tab");
  const resolvedTab =
    requestedTab && tabs.some((tab) => tab.id === requestedTab) ? requestedTab : defaultTab;
  const serverTab = resolvedTab;
  const [activeTab, setActiveTab] = useOptimistic(serverTab);

  const allTabs: SidebarTab[] = tabs.map((t) => ({
    id: t.id,
    label: t.label,
    icon: getAdminTabIcon(t.iconName),
  }));

  const navigate = (tab: string) => {
    if (tab === activeTab) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    // The page number belongs to the list being left; a new tab starts at page one.
    params.delete("page");
    const url = `${pathname}?${params.toString()}`;
    window.history.replaceState(null, "", url);
    startTransition(() => {
      setActiveTab(tab);
      router.replace(url, { scroll: false });
    });
  };

  return (
    <div className="flex w-full flex-col gap-6 md:flex-row md:gap-8">
      {/*
        Desktop: a panel of buttons that stays in view while the tab scrolls.
        Not the shadcn `Sidebar`: its provider is built for a collapsible app
        shell, so it takes over Ctrl/Cmd+B and writes a cookie even when the
        sidebar cannot collapse.
      */}
      <Card className="sticky top-6 hidden w-56 shrink-0 gap-0 self-start rounded-xl p-2 shadow-none md:block">
        <nav aria-label="Admin navigation">
          <ul className="flex flex-col gap-1">
            {allTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <li key={tab.id}>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-current={active ? "page" : undefined}
                    onClick={() => navigate(tab.id)}
                    className={cn(
                      "w-full justify-start gap-2 px-2 font-normal",
                      active && "bg-accent font-medium text-accent-foreground",
                    )}
                  >
                    <tab.icon />
                    <span className="flex-1 truncate text-left">{tab.label}</span>
                    {tab.id === badgeTabId && pendingRequestCount > 0 && (
                      <Badge variant="destructive" className="h-5 min-w-5 px-1.5 tabular-nums">
                        <span className="sr-only">Pending requests: </span>
                        {pendingRequestCount}
                      </Badge>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>
      </Card>

      {/* Mobile horizontal tabs — 44px touch targets per Apple HIG / WCAG 2.5.5 */}
      <div className="md:hidden relative">
        <nav
          className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Admin navigation"
        >
          {allTabs.map((tab) => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? "default" : "ghost"}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => navigate(tab.id)}
              className={cn(
                // The schedule's pill look, with an icon and a 44px touch target.
                pill.base,
                "min-h-[44px] gap-1.5 has-[>svg]:px-5",
                activeTab === tab.id ? pill.selected : pill.unselected,
              )}
            >
              <tab.icon className="h-4 w-4 shrink-0" />
              {tab.label}
              {tab.id === badgeTabId && pendingRequestCount > 0 && (
                <Badge
                  variant={activeTab === tab.id ? "secondary" : "destructive"}
                  className="h-5 min-w-5 flex items-center justify-center px-1.5 text-xs"
                >
                  {pendingRequestCount}
                </Badge>
              )}
            </Button>
          ))}
        </nav>
        {/* Scroll fade hint */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-background to-transparent" />
      </div>

      {/* Content area: on a tab switch, show the placeholder for the tab being opened */}
      <div className="flex-1 min-w-0">
        {isPending && <LoadingAdminContent tab={activeTab} />}
        {!isPending && children}
      </div>
    </div>
  );
}
