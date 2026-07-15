CREATE TABLE public.company_industry_staging (company TEXT PRIMARY KEY, industry TEXT NOT NULL);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_industry_staging TO authenticated;
GRANT ALL ON public.company_industry_staging TO service_role;
ALTER TABLE public.company_industry_staging ENABLE ROW LEVEL SECURITY;