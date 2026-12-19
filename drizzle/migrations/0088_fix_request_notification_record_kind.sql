DO $migration$
DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.hr_notify_event()'::regprocedure) INTO definition;
  IF strpos(definition, 'NEW.kind::text') = 0 THEN
    RAISE EXCEPTION 'Expected notification kind expression was not found';
  END IF;
  definition := replace(definition, 'NEW.kind::text', '(to_jsonb(NEW) ->> ''kind'')');
  EXECUTE definition;
END
$migration$;