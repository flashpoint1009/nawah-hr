import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";

/** Moved into the company settings center; old links keep working. */
export const Route = createFileRoute("/_authenticated/pay-plans")({
  staticData: { sitemap: false },
  head: () => pageHead("خطط الأجور | نواة", "معالج خطط الأجور بخمس خطوات مع معاينة لحظية للحسابات"),
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "salary" } });
  },
});
