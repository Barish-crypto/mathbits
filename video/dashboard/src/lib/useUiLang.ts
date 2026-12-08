"use client";

import { useEffect, useState } from "react";
import {
  type UiLang,
  UI_LANG_EVENT,
  normalizeUiLang,
  readUiLang,
  writeUiLang,
} from "./uiLocale";

/** Subscribe to VI/EN preference; updates across tabs/components. */
export function useUiLang(): [UiLang, (lang: UiLang) => void] {
  const [lang, setLang] = useState<UiLang>("vi");

  useEffect(() => {
    setLang(readUiLang());
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== "mathbits.uiLang") return;
      setLang(readUiLang());
    };
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setLang(normalizeUiLang(detail));
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(UI_LANG_EVENT, onCustom as EventListener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(UI_LANG_EVENT, onCustom as EventListener);
    };
  }, []);

  const set = (next: UiLang) => {
    const n = normalizeUiLang(next);
    writeUiLang(n);
    setLang(n);
  };

  return [lang, set];
}
