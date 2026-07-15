-- Restrict nomination updates to the owner
DROP POLICY IF EXISTS "Approved users can update any nomination" ON public.lead_nominations;
CREATE POLICY "Approved users can update own nominations"
ON public.lead_nominations
FOR UPDATE
TO authenticated
USING (is_approved(auth.uid()) AND auth.uid() = user_id)
WITH CHECK (is_approved(auth.uid()) AND auth.uid() = user_id);

-- Lock down SECURITY DEFINER helper functions so they cannot be called directly
-- from the public API. They remain usable inside RLS policies and triggers.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;