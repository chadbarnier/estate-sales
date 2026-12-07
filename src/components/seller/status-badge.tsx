import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/lib/seller/data";

export function SaleStatusBadge({ status }: { status: string }) {
  const variant =
    status === "scheduled" || status === "live" ? "default" : status === "draft" ? "outline" : "secondary";
  return <Badge variant={variant}>{STATUS_LABELS[status] ?? status}</Badge>;
}
