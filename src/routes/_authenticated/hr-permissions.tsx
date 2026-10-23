import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";

/** Moved into the company settings center; old links keep working. */
export const Route = createFileRoute("/_authenticated/hr-permissions")({
  staticData: { sitemap: false },
  head: () => pageHead("صلاحيات الموارد البشرية | نواة", "نواة — صلاحيات الموارد البشرية لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "access" } });
  },
});
