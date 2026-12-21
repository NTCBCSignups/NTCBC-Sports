import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export function LoadingAdminContent() {
  return (
    <div className="flex-1 min-w-0 space-y-4 animate-in fade-in duration-300">
      <div className="flex items-center gap-3 py-4">
        <Spinner aria-hidden="true" className="size-5 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="gap-3 rounded-lg px-4 py-3 shadow-none">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-12 rounded-full" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
