import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const field =
  "w-full rounded-lg bg-ku-elevated border border-ku-border px-3 py-2.5 text-ku-text placeholder:text-ku-faint focus:border-ku-accent/60 transition duration-ku min-h-[44px]";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${field} ${className}`} {...props} />;
}

export function TextArea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${field} min-h-[88px] ${className}`} {...props} />;
}
