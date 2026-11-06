import { useSyncExternalStore } from "react";
import { Languages } from "lucide-react";

export type SiteLang = "ar" | "en";
const KEY = "nawah-lang";
const listeners = new Set<() => void>();

function read(): SiteLang {
  try { return window.localStorage.getItem(KEY) === "en" ? "en" : "ar"; } catch { return "ar"; }
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
}

export function setSiteLang(lang: SiteLang) {
  try { window.localStorage.setItem(KEY, lang); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

/** Public-site language. Server render is always Arabic; the saved choice applies after hydration. */
export function useSiteLang() {
  const lang = useSyncExternalStore(subscribe, read, () => "ar" as SiteLang);
  const t = (ar: string, en: string) => (lang === "en" ? en : ar);
  return { lang, t, dir: (lang === "en" ? "ltr" : "rtl") as "ltr" | "rtl" };
}

export function LangToggle({ className = "" }: { className?: string }) {
  const { lang } = useSiteLang();
  const next: SiteLang = lang === "en" ? "ar" : "en";
  return (
    <button type="button" className={`landing-lang-toggle ${className}`} onClick={() => setSiteLang(next)} aria-label={lang === "en" ? "التبديل إلى العربية" : "Switch to English"} lang={next}>
      <Languages size={16} aria-hidden />{lang === "en" ? "العربية" : "English"}
    </button>
  );
}
