CREATE UNIQUE INDEX IF NOT EXISTS tenants_email_domain_unique_idx
ON public.tenants (lower(btrim(email_domain)))
WHERE email_domain IS NOT NULL AND btrim(email_domain) <> '';

COMMENT ON COLUMN public.tenants.email_domain IS 'Company sign-in email domain. Automatically derived from the company name when not supplied; unique across companies.';