import type { ReactNode } from "react";

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "accent";
}) {
  const map = {
    neutral: "bg-ku-surface2 text-ku-muted border-ku-border",
    ok: "bg-emerald-950/50 text-ku-ok border-emerald-800/50",
    warn: "bg-amber-950/40 text-ku-warn border-amber-800/40",
    danger: "bg-red-950/40 text-ku-danger border-red-800/40",
    accent: "bg-ku-accentDim text-ku-accentText border-ku-accent/30",
  } as const;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] uppercase tracking-wide ${map[tone]}`}
    >
      {children}
    </span>
  );
}

export function verificationTone(
  status: string | undefined
): "ok" | "warn" | "danger" | "neutral" | "accent" {
  const s = (status || "").toUpperCase();
  if (s === "VERIFIED" || s === "STRONGLY_SUPPORTED") return "ok";
  if (s === "PARTIALLY_SUPPORTED" || s === "PROPOSED") return "warn";
  if (s === "CONTESTED" || s === "REFUTED") return "danger";
  if (s === "UNVERIFIED") return "neutral";
  return "accent";
}
