import { RouteLink as Link } from "@/components/sports/route-navigation";
import { Button } from "@/components/ui/button";
import { History } from "lucide-react";

export default function PastSessionsButton({ sport }: { sport: string }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={`/${sport}/past`} aria-label="Your past sessions" title="Your past sessions">
        <History className="h-4 w-4" />
      </Link>
    </Button>
  );
}
