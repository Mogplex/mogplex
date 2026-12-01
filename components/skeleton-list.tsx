import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Placeholder rows shown while a list loads. Size the rows like the resolved
 * items so the layout does not shift when data arrives; the accessible label
 * names what is loading.
 */
export function SkeletonList({
  label,
  rows = 3,
  className,
  rowClassName = "h-12",
}: {
  label: string;
  rows?: number;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <div role="status" aria-label={label} className={cn("space-y-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={cn("w-full rounded-sm", rowClassName)} />
      ))}
    </div>
  );
}
