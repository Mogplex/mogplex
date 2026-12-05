import Link from "next/link";
import { EmptyState } from "@/components/kit/empty-state";
import { Button } from "@/components/ui/button";

/**
 * `notFound()` from a page inside the app shell (an unknown settings section,
 * a run that does not exist). The shell stays up, so this is a kit empty
 * state in the page column; the root notice template is for paths outside
 * the shell.
 */
export default function ScopeNotFound() {
  return (
    <div className="flex min-h-full items-center justify-center px-6 py-12">
      <EmptyState
        className="w-full max-w-md"
        titleTag="h2"
        title="Page not found"
        text="Nothing lives at this address in your workspace."
        actions={
          <Button asChild variant="secondary">
            <Link href="/">Command Center</Link>
          </Button>
        }
      />
    </div>
  );
}
