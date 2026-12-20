import AdminSessionsList from "@/components/sports/admin/admin-tabs/sessions-list";
import type { AdminTabProps } from "@/config/admin-tab-registry";

export default function AdminTabUpcoming({ sport, page }: AdminTabProps) {
  return <AdminSessionsList sport={sport} scope="upcoming" page={page} />;
}
