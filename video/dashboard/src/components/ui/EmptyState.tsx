import type { ReactNode } from "react";

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-ku-border bg-ku-elevated/50 px-6 py-10 text-center">
      <h3 className="ku-display text-lg text-ku-text">{title}</h3>
      {detail ? <p className="mt-2 text-sm text-ku-muted max-w-md mx-auto">{detail}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-ku-danger/40 bg-red-950/30 px-4 py-3 text-sm text-ku-danger"
    >
      {message}
    </div>
  );
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="animate-pulse rounded-lg border border-ku-border bg-ku-surface2/60 px-4 py-6 text-sm text-ku-muted">
      {label}
    </div>
  );
}
