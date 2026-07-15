ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS geo text;
CREATE INDEX IF NOT EXISTS leads_geo_idx ON public.leads(geo);