DROP POLICY IF EXISTS "Approved users can update own nominations" ON public.lead_nominations;

CREATE POLICY "Approved users can update any nomination"
ON public.lead_nominations
FOR UPDATE
TO authenticated
USING (is_approved(auth.uid()))
WITH CHECK (is_approved(auth.uid()));