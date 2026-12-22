import { CircleDashed, Repeat, Sparkles, UserMinus, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS, type PlayerCategory } from "../compute";

// Each group has its own icon as well as its own tint, so the badge never
// relies on colour alone.
const CATEGORY_STYLE: Record<PlayerCategory, { icon: LucideIcon; className: string }> = {
  regular: {
    icon: Repeat,
    className: "border-status-success-border bg-status-success text-status-success-foreground",
  },
  newcomer: {
    icon: Sparkles,
    className: "border-status-info-border bg-status-info text-status-info-foreground",
  },
  stopped: {
    icon: UserMinus,
    className:
      "border-status-destructive-border bg-status-destructive text-status-destructive-foreground",
  },
  occasional: {
    icon: CircleDashed,
    className: "text-muted-foreground",
  },
};

export default function CategoryBadge({
  category,
  className,
}: {
  category: PlayerCategory;
  className?: string;
}) {
  const { icon: Icon, className: tint } = CATEGORY_STYLE[category];
  return (
    <Badge variant="outline" className={cn("shrink-0", tint, className)}>
      <Icon aria-hidden />
      {CATEGORY_LABELS[category].badge}
    </Badge>
  );
}
