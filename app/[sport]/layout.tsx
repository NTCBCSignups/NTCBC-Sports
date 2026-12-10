import { SessionPreviewProvider } from "@/components/sports/session/session-preview";
import { getUser } from "@/lib/supabase/user";

export default async function SportLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ sport: string }>;
}) {
  const { sport } = await params;
  const user = await getUser();

  return (
    <SessionPreviewProvider
      key={JSON.stringify([sport, user?.id])}
      sport={sport}
      userId={user?.id ?? null}
    >
      {children}
    </SessionPreviewProvider>
  );
}
