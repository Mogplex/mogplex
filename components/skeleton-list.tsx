import { SkeletonListRow } from "@/components/kit/skeleton-row";
import { cn } from "@/lib/utils";

/**
 * Placeholder rows shown while a list loads: 44px kit skeleton rows (status
 * ring, main bar, end bar). `rowClassName` can set a taller height (`h-14`,
 * `h-28`) where the resolved items are taller, so the layout does not shift
 * when data arrives; the accessible label names what is loading.
 */
export function SkeletonList({
  label,
  rows = 3,
  className,
  rowClassName,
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
        <SkeletonListRow key={index} className={rowClassName} />
      ))}
    </div>
  );
}
