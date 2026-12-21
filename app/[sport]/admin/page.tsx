import { notFound, redirect } from "next/navigation";
import NavigationBoundary from "@/components/sports/navigation-boundary";
import { createClient } from "@/lib/supabase/server";
import { getUser, getUserSportRole } from "@/lib/supabase/user";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { type AdminTabMeta, Role } from "@/config/config-resolver";
import { SETTINGS_ADMIN_TAB } from "@/config/admin-tab-metadata";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import AdminLayout from "@/components/sports/admin/admin-sidebar";
import { getAdminTabComponent } from "@/config/admin-tab-registry";
import { LoadingAdminContent } from "@/components/sports/loading-content";
import { getAccessRequests } from "@/lib/get-data";
import { parsePage } from "@/lib/pagination";

function withSettingsTab(tabs: AdminTabMeta[]): AdminTabMeta[] {
  const nonSettingsTabs = tabs.filter((tab) => tab.id !== SETTINGS_ADMIN_TAB.id);
  return [SETTINGS_ADMIN_TAB, ...nonSettingsTabs];
}

function resolveDefaultAdminTab(tabs: AdminTabMeta[], configuredDefaultTab?: string): string {
  const normalizedConfiguredDefault = configuredDefaultTab?.trim();
  if (normalizedConfiguredDefault && tabs.some((tab) => tab.id === normalizedConfiguredDefault)) {
    return normalizedConfiguredDefault;
  }

  if (tabs.some((tab) => tab.id === SETTINGS_ADMIN_TAB.id)) {
    return SETTINGS_ADMIN_TAB.id;
  }

  return tabs[0]?.id ?? SETTINGS_ADMIN_TAB.id;
}

async function AdminShell({
  sport,
  userId,
  tabs,
  activeTab,
  page,
}: {
  sport: string;
  userId: string;
  tabs: AdminTabMeta[];
  activeTab: string;
  page: number;
}) {
  const accessRequests = await getAccessRequests(sport);
  const pendingRequestCount = accessRequests.filter((r) => r.status === "pending").length;

  const TabComponent = getAdminTabComponent(activeTab);

  return (
    <AdminLayout pendingRequestCount={pendingRequestCount} tabs={tabs} defaultTab={activeTab}>
      {TabComponent ? (
        <TabComponent sport={sport} userId={userId} page={page} />
      ) : (
        <p className="text-sm text-muted-foreground py-4">Unknown tab.</p>
      )}
    </AdminLayout>
  );
}

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ sport: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { sport } = await params;
  const config = await getResolvedSportConfig(sport);
  if (!config) notFound();

  const { tab, page } = await searchParams;
  const supabase = await createClient();
  const user = await getUser();

  if (!user) redirect(`/${sport}`);

  const { role } = await getUserSportRole(supabase, user.id, sport);
  if (role < Role.admin) redirect(`/${sport}`);

  const adminTabs = withSettingsTab(config.adminTabs ?? []);
  const defaultTab = resolveDefaultAdminTab(adminTabs, config.defaultAdminTab);
  const activeTab = tab && adminTabs.some((candidate) => candidate.id === tab) ? tab : defaultTab;

  return (
    <div className="max-w-6xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav
        items={[
          { label: "NTCBC", href: "/" },
          { label: `${config.emoji} ${config.name}`, href: `/${sport}` },
        ]}
        current="Admin"
      />

      <h1 className="text-3xl font-bold text-foreground">{config.name} Admin</h1>

      {/* The side panel needs only the config, so the placeholder shows the real
          one (without the pending-request badge) around the loading tab. */}
      <NavigationBoundary
        fallback={
          <AdminLayout pendingRequestCount={0} tabs={adminTabs} defaultTab={activeTab}>
            <LoadingAdminContent tab={activeTab} />
          </AdminLayout>
        }
      >
        <AdminShell
          sport={sport}
          userId={user.id}
          tabs={adminTabs}
          activeTab={activeTab}
          page={parsePage(page)}
        />
      </NavigationBoundary>
    </div>
  );
}
