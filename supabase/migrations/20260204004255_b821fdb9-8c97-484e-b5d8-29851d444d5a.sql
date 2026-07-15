-- Update seniority check constraint to allow Miro values
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_seniority_check;
ALTER TABLE public.leads ADD CONSTRAINT leads_seniority_check 
  CHECK (seniority = ANY (ARRAY['Junior'::text, 'Mid-level'::text, 'Senior'::text, 'Senior/Decision-Adjacent'::text, 'Individual Contributor'::text, 'Not specified'::text]));

-- Update priority check to match Miro values (Strong, Medium, Weak already match)