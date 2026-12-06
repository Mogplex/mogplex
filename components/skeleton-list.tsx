import { SkeletonListRow } from "@/components/kit/skeleton-row";
import { cn } from "@/lib/utils";

/**
 * Placeholder rows shown while a list loads: kit skeleton rows (status ring,
 * main bar, end bar). Size the rows like the resolved items so the layout
 * does not shift when data arrives; the accessible label names what is
 * loading.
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
