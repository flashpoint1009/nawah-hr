-- 1) Prevent circular reporting lines at the database level (defense in depth behind the UI guard)
CREATE OR REPLACE FUNCTION public.profiles_prevent_manager_cycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.manager_id IS NULL OR NEW.manager_id = NEW.id THEN
    IF NEW.manager_id = NEW.id THEN
      RAISE EXCEPTION 'لا يمكن أن يكون الموظف مديراً لنفسه';
    END IF;
    RETURN NEW;
  END IF;
  IF EXISTS (
    WITH RECURSIVE chain AS (
      SELECT p.id, p.manager_id FROM public.profiles p WHERE p.id = NEW.manager_id
      UNION ALL
      SELECT p.id, p.manager_id FROM public.profiles p JOIN chain c ON p.id = c.manager_id
    )
    SELECT 1 FROM chain WHERE id = NEW.id
  ) THEN
    RAISE EXCEPTION 'تعيين هذا المدير يُنشئ تسلسلاً إدارياً دائرياً';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_manager_cycle ON public.profiles;
CREATE TRIGGER trg_profiles_manager_cycle
BEFORE INSERT OR UPDATE OF manager_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_prevent_manager_cycle();

-- 2) Employees may read only their own payslip entries (HR roles keep their existing broader policies)
CREATE POLICY "Employees read own payslip entries"
ON public.payroll_entries
FOR SELECT
TO authenticated
USING (user_id = auth.uid());