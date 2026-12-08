import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary:
    "bg-ku-accent text-ku-bg hover:brightness-110 font-semibold shadow-ku disabled:opacity-50",
  secondary:
    "bg-ku-surface2 text-ku-text border border-ku-border hover:border-ku-accent/40 disabled:opacity-50",
  ghost: "bg-transparent text-ku-muted hover:text-ku-text hover:bg-ku-surface2 disabled:opacity-50",
  danger: "bg-ku-danger/20 text-ku-danger border border-ku-danger/40 hover:bg-ku-danger/30",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; children: ReactNode }) {
  return (
    <button
      type={props.type || "button"}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm transition duration-ku min-h-[44px] ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
