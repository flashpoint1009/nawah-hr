alter table public.tenants add column if not exists email_domain text;
update public.tenants set email_domain='nilco.com' where id='00000000-0000-0000-0000-000000000001';