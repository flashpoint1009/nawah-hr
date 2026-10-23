import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";

/** Moved into the company settings center; old links keep working. */
export const Route = createFileRoute("/_authenticated/sites")({
  staticData: { sitemap: false },
  head: () => pageHead("المواقع | نواة", "نواة — المواقع لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "shifts" } });
  },
});
