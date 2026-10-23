import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";

/** Moved into the company settings center; old links keep working. */
export const Route = createFileRoute("/_authenticated/devices")({
  staticData: { sitemap: false },
  head: () => pageHead("الأجهزة | نواة", "اعتماد أجهزة تسجيل الحضور وإدارة أجهزة البصمة بالفروع"),
  beforeLoad: () => {
    throw redirect({ to: "/settings", search: { tab: "devices" } });
  },
});
