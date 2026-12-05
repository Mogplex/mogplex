"use client";

export function ControlErrorBanner({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return <div className="control-banner"><div role="alert">{message}{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div></div>;
}

export function ControlConversationLoading() {
  return <div role="status" aria-label="Loading conversation" className="control-timeline"><div className="control-timeline-inner"><span className="sr-only">Loading conversation</span><div className="control-skeleton h-4 w-1/3" /><div className="control-skeleton h-20 w-3/4" /><div className="control-skeleton ml-auto h-16 w-1/2" /><div className="control-skeleton h-24 w-3/4" /></div></div>;
}
