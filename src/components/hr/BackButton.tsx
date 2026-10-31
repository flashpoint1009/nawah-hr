import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

/** زر رجوع للشاشة السابقة في تاريخ التنقل؛ يستخدم الصفحة الافتراضية إن لم يوجد سجل. */
export function BackButton({ className = "", fallback = "/dashboard" }: { className?: string; fallback?: string }) {
  const router = useRouter();
  const navigate = useNavigate();
  const goBack = () => {
    const canBack = typeof router.history.canGoBack === "function" ? router.history.canGoBack() : window.history.length > 1;
    if (canBack) router.history.back();
    else navigate({ to: fallback, replace: true });
  };
  return (
    <button type="button" onClick={goBack} aria-label="رجوع للشاشة السابقة" title="رجوع"
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-foreground transition-colors hover:bg-muted ${className}`}>
      <ArrowRight className="h-5 w-5" />
    </button>
  );
}
