-- Add company_size column to leads table
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS company_size text;

-- Add check constraint for valid company sizes
ALTER TABLE public.leads ADD CONSTRAINT leads_company_size_check 
CHECK (company_size IS NULL OR company_size = ANY (ARRAY['Enterprise'::text, 'Mid-market'::text, 'Small-business'::text]));