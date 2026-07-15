DROP POLICY IF EXISTS "Approved users can insert leads" ON public.leads;

CREATE POLICY "Admins can insert leads"
ON public.leads
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));