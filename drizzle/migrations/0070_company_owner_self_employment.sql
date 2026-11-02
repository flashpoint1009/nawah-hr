CREATE OR REPLACE FUNCTION public.apply_setup_responsible() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb:=NEW.draft->'responsible'; actor uuid:=auth.uid(); employed boolean; title text; base numeric; extra numeric; previous public.profiles%ROWTYPE;
BEGIN
 IF NEW.status<>'completed' OR r IS NULL OR r='null'::jsonb THEN RETURN NEW; END IF;
 IF NOT public.company_setup_owner() OR NEW.tenant_id IS DISTINCT FROM public.current_tenant_id() OR (r->>'user_id')::uuid IS DISTINCT FROM actor THEN RAISE EXCEPTION 'اختيار الوظيفة متاح لحسابك فقط'; END IF;
 IF jsonb_typeof(r->'employed') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'حدد التسجيل كموظف'; END IF;
 employed:=(r->>'employed')::boolean; title:=trim(coalesce(r->>'job_title','')); base:=(r->>'base_salary')::numeric; extra:=(r->>'non_taxable_salary')::numeric;
 IF length(title)>250 OR (employed AND title='') OR base IS NULL OR extra IS NULL OR base<0 OR base>1000000 OR extra<0 OR extra>1000000 THEN RAISE EXCEPTION 'راجع بيانات الوظيفة والراتب'; END IF;
 SELECT * INTO previous FROM public.profiles WHERE id=actor AND tenant_id=NEW.tenant_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'حساب المسؤول خارج الشركة'; END IF;
 IF NOT public.tenant_has_feature(NEW.tenant_id,'payroll') AND (base IS DISTINCT FROM previous.base_salary OR extra IS DISTINCT FROM previous.non_taxable_salary) THEN RAISE EXCEPTION 'تعديل الراتب يحتاج إتاحة الرواتب'; END IF;
 IF previous.job_title IS NOT DISTINCT FROM title AND previous.hr_hidden IS NOT DISTINCT FROM NOT employed AND (NOT employed OR (previous.base_salary IS NOT DISTINCT FROM base AND previous.non_taxable_salary IS NOT DISTINCT FROM extra)) THEN RETURN NEW; END IF;
 UPDATE public.profiles SET job_title=title,hr_hidden=NOT employed,base_salary=CASE WHEN employed THEN base ELSE base_salary END,non_taxable_salary=CASE WHEN employed THEN extra ELSE non_taxable_salary END WHERE id=actor AND tenant_id=NEW.tenant_id;
 INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,row_id,action,old_data,new_data) VALUES(NEW.tenant_id,actor,'profiles',actor,'self_employment_setup',jsonb_build_object('job_title',previous.job_title,'hr_hidden',previous.hr_hidden,'base_salary',previous.base_salary,'non_taxable_salary',previous.non_taxable_salary),jsonb_build_object('job_title',title,'hr_hidden',NOT employed,'base_salary',CASE WHEN employed THEN base ELSE previous.base_salary END,'non_taxable_salary',CASE WHEN employed THEN extra ELSE previous.non_taxable_salary END));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.apply_setup_responsible() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER company_setup_responsible BEFORE INSERT OR UPDATE ON public.hr_company_setup FOR EACH ROW EXECUTE FUNCTION public.apply_setup_responsible();