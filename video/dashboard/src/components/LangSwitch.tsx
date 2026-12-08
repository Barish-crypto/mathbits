"use client";

import type { UiLang } from "@/lib/uiLocale";

export function LangSwitch({
  lang,
  onChange,
  compact = false,
}: {
  lang: UiLang;
  onChange: (lang: UiLang) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact
          ? "inline-flex rounded-lg border border-ku-border overflow-hidden"
          : "inline-flex rounded-lg border border-gray-600 overflow-hidden"
      }
      role="group"
      aria-label={lang === "vi" ? "Ngôn ngữ giao diện" : "UI language"}
    >
      {(["vi", "en"] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => onChange(code)}
            className={
              compact
                ? `px-2.5 py-1.5 text-xs font-semibold min-h-[36px] ${
                    active
                      ? "bg-ku-accent text-ku-bg"
                      : "bg-transparent text-ku-muted hover:text-ku-text"
                  }`
                : `px-3 py-2 text-sm font-medium min-h-[40px] ${
                    active ? "bg-teal-600 text-white" : "bg-gray-800 text-gray-400 hover:text-white"
                  }`
            }
            aria-pressed={active}
          >
            {code === "vi" ? "VI" : "EN"}
          </button>
        );
      })}
    </div>
  );
}
