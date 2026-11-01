import { createFileRoute } from "@tanstack/react-router";
import { BuildCompanyWizard } from "@/components/hr/platform/BuildCompanyWizard";

export const Route = createFileRoute("/_authenticated/companies_/new")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "بناء شركة جديدة | منصة نواة" },
    { name: "description", content: "معالج مالك المنصة لإنشاء شركة عميل وتجهيز شاشاتها وموظفيها وتسليمها لمسؤولها." },
    { property: "og:title", content: "بناء شركة جديدة | منصة نواة" },
    { property: "og:description", content: "إنشاء شركة عميل وتسليمها لمسؤولها في أربع خطوات." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: BuildCompanyWizard,
});
