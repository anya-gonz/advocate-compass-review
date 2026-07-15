DROP POLICY IF EXISTS "Approved users can update own nominations" ON public.lead_nominations;

CREATE POLICY "Approved users can update nominations"
ON public.lead_nominations
FOR UPDATE
USING (is_approved(auth.uid()))
WITH CHECK (is_approved(auth.uid()));