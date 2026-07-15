
-- 1. Lock down csv-uploads bucket to admins only
DROP POLICY IF EXISTS "Service role can read csv-uploads" ON storage.objects;
DROP POLICY IF EXISTS "Service role can insert csv-uploads" ON storage.objects;

CREATE POLICY "Admins can read csv-uploads"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'csv-uploads' AND public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can insert csv-uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'csv-uploads' AND public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can update csv-uploads"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'csv-uploads' AND public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (bucket_id = 'csv-uploads' AND public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can delete csv-uploads"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'csv-uploads' AND public.has_role(auth.uid(), 'admin'::public.app_role));

-- 2. Scope nomination updates to owner (admins already have a separate policy)
DROP POLICY IF EXISTS "Approved users can update nominations" ON public.lead_nominations;

CREATE POLICY "Approved users can update own nominations"
ON public.lead_nominations
FOR UPDATE
TO authenticated
USING (public.is_approved(auth.uid()) AND auth.uid() = user_id)
WITH CHECK (public.is_approved(auth.uid()) AND auth.uid() = user_id);

-- 3. Revoke EXECUTE on SECURITY DEFINER role helpers from anon/authenticated
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO service_role;
