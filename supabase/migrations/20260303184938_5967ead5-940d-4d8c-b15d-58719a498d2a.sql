-- Add is_reference_candidate boolean to leads
ALTER TABLE public.leads ADD COLUMN is_reference_candidate boolean NOT NULL DEFAULT false;