import { RouteLink as Link } from "@/components/sports/route-navigation";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminButton({ sport }: { sport: string }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={`/${sport}/admin`} aria-label="Admin">
        <Settings className="h-4 w-4" />
      </Link>
    </Button>
  );
}
