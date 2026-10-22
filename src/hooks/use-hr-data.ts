import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export function useEmployees() {
  return useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles_access").select("*").order("employee_code");
      if (error) throw error;
      return data as Profile[];
    },
  });
}

export function useNameOf() {
  const { data } = useEmployees();
  return (id: string | null | undefined) => data?.find((e) => e.id === id)?.full_name ?? "—";
}

export function useDepartments() {
  return useQuery({
    queryKey: ["hr_departments"],
    queryFn: async () => (await supabase.from("hr_departments").select("*").order("name")).data ?? [],
  });
}
export function useSites() {
  return useQuery({
    queryKey: ["hr_sites"],
    queryFn: async () => (await supabase.from("hr_sites").select("*").order("name")).data ?? [],
  });
}
export function useShifts() {
  return useQuery({
    queryKey: ["hr_shifts"],
    queryFn: async () => (await supabase.from("hr_shifts").select("*").order("name")).data ?? [],
  });
}
export function usePayPlans() {
  return useQuery({
    queryKey: ["hr_pay_plans"],
    queryFn: async () => (await supabase.from("hr_pay_plans").select("*").order("plan_no")).data ?? [],
  });
}

/** Haversine distance in meters. */
export function distanceMeters(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const todayCairo = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
