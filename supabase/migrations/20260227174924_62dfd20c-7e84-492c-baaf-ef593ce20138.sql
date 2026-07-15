
CREATE POLICY "Public can view leads (anon)"
ON public.leads
FOR SELECT
TO anon
USING (true);
