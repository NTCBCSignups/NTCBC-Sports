"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar";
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
    // The provider only supplies context for the shadcn sidebar parts; this is
    // an in-page panel, so the full-height app-shell sizing is switched off.
    <SidebarProvider className="min-h-0 flex-col gap-6 md:flex-row md:gap-8">
      {/* Desktop: a static shadcn sidebar that stays in view while the tab scrolls */}
      <Sidebar
        collapsible="none"
        className="sticky top-6 hidden h-auto w-56 shrink-0 self-start rounded-xl border md:flex"
      >
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <nav aria-label="Admin navigation">
                <SidebarMenu>
                  {allTabs.map((tab) => (
                    <SidebarMenuItem key={tab.id}>
                      <SidebarMenuButton
                        isActive={activeTab === tab.id}
                        aria-current={activeTab === tab.id ? "page" : undefined}
                        onClick={() => navigate(tab.id)}
                      >
                        <tab.icon />
                        <span>{tab.label}</span>
                      </SidebarMenuButton>
                      {tab.id === badgeTabId && pendingRequestCount > 0 && (
                        <SidebarMenuBadge className="bg-destructive text-white peer-hover/menu-button:text-white peer-data-[active=true]/menu-button:text-white">
                          <span className="sr-only">Pending requests: </span>
                          {pendingRequestCount}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </nav>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>

      {/* Mobile horizontal tabs — 44px touch targets per Apple HIG / WCAG 2.5.5 */}
      <div className="md:hidden relative">
        <nav
          className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Admin navigation"
        >
          {allTabs.map((tab) => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? "default" : "ghost"}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => navigate(tab.id)}
              className={cn(
                "h-auto min-h-[44px] gap-1.5 rounded-full px-3.5 py-2.5 has-[>svg]:px-3.5",
                activeTab === tab.id ? "shadow-sm" : "bg-muted text-muted-foreground",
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
    </SidebarProvider>
  );
}
