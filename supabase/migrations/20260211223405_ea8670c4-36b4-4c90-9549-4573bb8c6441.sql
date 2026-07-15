CREATE POLICY "Approved users can insert leads"
  ON public.leads
  FOR INSERT
  TO authenticated
  WITH CHECK (is_approved(auth.uid()));