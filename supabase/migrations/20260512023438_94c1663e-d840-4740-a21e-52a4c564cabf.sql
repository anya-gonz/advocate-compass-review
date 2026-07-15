ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS is_whitelabeled boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_leads_is_whitelabeled ON public.leads(is_whitelabeled);