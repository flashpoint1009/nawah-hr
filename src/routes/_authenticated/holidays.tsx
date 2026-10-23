import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";

/** Moved into the company settings center; old links keep working. */
export const Route = createFileRoute("/_authenticated/holidays")({
  staticData: { sitemap: false },
  head: () => pageHead("العطلات الرسمية | نواة", "نواة — العطلات الرسمية لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "leave" } });
  },
});
