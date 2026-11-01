import { SCREEN_CHOICES } from "./screen-access";
import { HR_PILLARS } from "./hr-workspace";

export type MenuSection = { id: string; title: string; items: string[] };
export const MENU_ITEMS = [{ key: "/m", label: "خدماتي", group: "الرئيسية" }, ...SCREEN_CHOICES.filter(c => c.key.startsWith("/") || c.key.startsWith("self:"))];
export function defaultMenu(): MenuSection[] {
  return [
    { id: "home", title: "الرئيسية وخدماتي", items: ["/dashboard", "/m", ...MENU_ITEMS.filter(c => c.key.startsWith("self:")).map(c => c.key)] },
    ...HR_PILLARS.map(p => ({ id: p.id, title: p.title, items: [...p.items] })),
    { id: "delivery", title: "التوصيل", items: ["/delivery", "/courier"] },
    { id: "operations", title: "التشغيل والأعمال", items: ["/tasks", "/sales", "/forms"] },
    { id: "settings", title: "الإعدادات وإدارة النظام", items: ["/settings", "/companies"] },
  ];
}
export function validateMenu(sections: MenuSection[]): boolean {
  const ids = new Set<string>(), items = new Set<string>();
  if (!sections.length || sections.length > 30) return false;
  return sections.every(s => {
    if (!s.id || ids.has(s.id) || !s.title.trim() || s.title.length > 60) return false;
    ids.add(s.id);
    return s.items.every(key => {
      if (items.has(key) || !MENU_ITEMS.some(c => c.key === key)) return false;
      items.add(key); return true;
    });
  });
}
export function resolveMenu(employee: MenuSection[] | null, company: MenuSection[] | null): MenuSection[] {
  return employee ?? company ?? defaultMenu();
}
export function visibleMenu(sections: MenuSection[], allowed: (key: string) => boolean): MenuSection[] {
  return sections.map(s => ({ ...s, items: s.items.filter(allowed) })).filter(s => s.items.length);
}
export function moveItem(sections: MenuSection[], key: string, sectionId: string): MenuSection[] {
  return sections.map(s => ({ ...s, items: [...s.items.filter(i => i !== key), ...(s.id === sectionId ? [key] : [])] }));
}
export function reorder<T>(items: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const copy = [...items]; const item = copy[index]; const other = copy[target];
  if (item === undefined || other === undefined) return items;
  copy[index] = other; copy[target] = item; return copy;
}