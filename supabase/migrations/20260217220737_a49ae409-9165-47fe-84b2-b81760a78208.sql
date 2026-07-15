
-- Create lead_nominations table (one row per lead+type nomination)
CREATE TABLE public.lead_nominations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    nomination_type TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Unique constraint: same lead can't be nominated for same type twice
ALTER TABLE public.lead_nominations ADD CONSTRAINT unique_lead_nomination UNIQUE (lead_id, nomination_type);

-- Enable RLS
ALTER TABLE public.lead_nominations ENABLE ROW LEVEL SECURITY;

-- Approved users can view all nominations
CREATE POLICY "Approved users can view nominations"
ON public.lead_nominations
FOR SELECT
USING (is_approved(auth.uid()));

-- Only admins can insert nominations
CREATE POLICY "Admins can insert nominations"
ON public.lead_nominations
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'));

-- Only admins can delete nominations
CREATE POLICY "Admins can delete nominations"
ON public.lead_nominations
FOR DELETE
USING (has_role(auth.uid(), 'admin'));

-- Index for fast lookups
CREATE INDEX idx_lead_nominations_lead_id ON public.lead_nominations(lead_id);
CREATE INDEX idx_lead_nominations_type ON public.lead_nominations(nomination_type);
