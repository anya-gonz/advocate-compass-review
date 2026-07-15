-- Update the source check constraint to include trustradius
ALTER TABLE public.leads DROP CONSTRAINT leads_source_check;
ALTER TABLE public.leads ADD CONSTRAINT leads_source_check CHECK (source = ANY (ARRAY['sidekick'::text, 'gong'::text, 'both'::text, 'trustradius'::text]));