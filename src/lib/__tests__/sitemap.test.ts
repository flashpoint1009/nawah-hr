import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { expect, it } from "vitest";
import { sitemapStaticPaths, sitemapXML } from "../sitemap";

it("includes public content but excludes auth and the entire private HR subtree", () => {
  const root = createRootRoute({ staticData: { sitemap: false } });
  const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { sitemap: true } });
  const auth = createRoute({ getParentRoute: () => root, path: "auth", staticData: { sitemap: false } });
  const privateLayout = createRoute({ getParentRoute: () => root, id: "_authenticated", staticData: { sitemap: "exclude-subtree" } });
  const payroll = createRoute({ getParentRoute: () => privateLayout, path: "payroll", staticData: { sitemap: true } });
  const router = createRouter({ routeTree: root.addChildren([home, auth, privateLayout.addChildren([payroll])]) });
  expect(sitemapStaticPaths(router)).toEqual(["/"]);
});

it("uses the public Nawah domain and does not invent lastmod dates", () => {
  const xml = sitemapXML("https://nawah.storhup.com", [{ path: "/" }]);
  expect(xml).toContain("<loc>https://nawah.storhup.com/</loc>");
  expect(xml).not.toContain("<lastmod>");
});