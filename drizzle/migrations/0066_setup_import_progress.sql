DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('public.company_setup_command(jsonb,integer,text)'::regprocedure) INTO body;
 body:=replace(body,$q$_action NOT IN ('draft','skipped','completed')$q$,$q$_action NOT IN ('draft','skipped','completed','imported')$q$);
 body:=replace(body,'VALUES(t,_draft,_action,coalesce(current_revision,0)+1,auth.uid())',$q$VALUES(t,_draft,CASE WHEN _action='imported' THEN 'completed' ELSE _action END,coalesce(current_revision,0)+1,auth.uid())$q$);
 EXECUTE body;
END $$;