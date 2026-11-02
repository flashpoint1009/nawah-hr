-- Integration test: executes the actual owner command, then rolls back all test changes.
BEGIN;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', p.id, 'role', 'authenticated')::text, true)
FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id
WHERE r.role='hr_manager' AND NOT public.is_master(p.id) AND public.tenant_has_feature(p.tenant_id,'pay_plans') LIMIT 1;
DO $$
DECLARE t uuid:=public.current_tenant_id(); owner uuid:=(current_setting('request.jwt.claims')::jsonb->>'sub')::uuid; d jsonb; rev integer; s uuid; plan uuid; employee uuid;
BEGIN
 IF t IS NULL THEN RAISE EXCEPTION 'An HR manager with pay plans is required for this test'; END IF;
 SELECT coalesce(revision,0) INTO rev FROM public.hr_company_setup WHERE tenant_id=t;
 SELECT jsonb_build_object('company',jsonb_build_object('name',name,'activity','Integration test','tax_id','','commercial_register','','address','Test address','phone','Test phone','contact_name','','contact_email',''),'shift',jsonb_build_object('name','Setup test shift','start_time','09:00','end_time','17:00','grace_minutes',15,'enabled',true),'policy',to_jsonb(ps)-'tenant_id'-'updated_at'-'updated_by','method','disabled','step',4,'sites','[]'::jsonb,'employees','[]'::jsonb)
 INTO d FROM public.tenants c JOIN public.payroll_settings ps ON ps.tenant_id=c.id WHERE c.id=t;
 IF d IS NULL THEN RAISE EXCEPTION 'Company settings are required'; END IF;
 d:=jsonb_set(d,'{policy,default_shift_id}','null');
 d:=jsonb_set(d,'{sites}',jsonb_build_array(jsonb_build_object('name','Integration test site','code','SETUP-TEST','address','Test address','latitude',30,'longitude',31,'radius_meters',250,'special',true,'method','disabled','allowance',100,'rules',d->'policy')));
 PERFORM public.company_setup_command(d,coalesce(rev,0),'completed');
 SELECT id,default_pay_plan_id INTO s,plan FROM public.hr_sites WHERE tenant_id=t AND code='SETUP-TEST';
 IF s IS NULL OR plan IS NULL THEN RAISE EXCEPTION 'Site and plan were not created'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.hr_pay_plan_items WHERE plan_id=plan AND label='بدل الموقع' AND amount=100) THEN RAISE EXCEPTION 'Site allowance was not saved'; END IF;
 SELECT id INTO employee FROM public.profiles WHERE tenant_id=t AND NOT hr_hidden AND id<>owner LIMIT 1;
 IF employee IS NULL THEN RAISE EXCEPTION 'An employee is required'; END IF;
 UPDATE public.profiles SET site_id=s WHERE id=employee;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=employee AND pay_plan_id=plan) THEN RAISE EXCEPTION 'Site plan was not applied automatically'; END IF;
 BEGIN
  PERFORM public.company_setup_command(d,coalesce(rev,0),'draft');
  RAISE EXCEPTION 'Stale revision accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM='Stale revision accepted' THEN RAISE; END IF;
 END;
END $$;
ROLLBACK;