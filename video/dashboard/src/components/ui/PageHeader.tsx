import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2 max-w-3xl">
        {eyebrow ? (
          <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">{eyebrow}</p>
        ) : null}
        <h1 className="ku-display text-3xl sm:text-4xl text-ku-text">{title}</h1>
        {description ? <p className="text-ku-muted text-base leading-relaxed">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
