ALTER TABLE public.lead_nominations
ADD COLUMN website_quote_status TEXT DEFAULT NULL
CHECK (website_quote_status IN ('approved', 'not_pursuing'));