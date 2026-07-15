
-- 1. Remove the anon SELECT policy on leads (was added by mistake)
DROP POLICY IF EXISTS "Public can view leads (anon)" ON public.leads;

-- 2. Update handle_new_user to auto-approve @miro.com emails
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    IF NEW.email ILIKE '%@miro.com' THEN
        INSERT INTO public.user_roles (user_id, role)
        VALUES (NEW.id, 'approved');
    ELSE
        INSERT INTO public.user_roles (user_id, role)
        VALUES (NEW.id, 'pending');
    END IF;
    RETURN NEW;
END;
$$;

-- 3. Allow approved users to insert nominations (not just admins)
CREATE POLICY "Approved users can insert nominations"
ON public.lead_nominations
FOR INSERT
TO authenticated
WITH CHECK (is_approved(auth.uid()) AND auth.uid() = user_id);

-- 4. Allow approved users to update their own nominations
CREATE POLICY "Approved users can update own nominations"
ON public.lead_nominations
FOR UPDATE
TO authenticated
USING (is_approved(auth.uid()) AND auth.uid() = user_id)
WITH CHECK (is_approved(auth.uid()) AND auth.uid() = user_id);

-- 5. Allow approved users to delete their own nominations
CREATE POLICY "Approved users can delete own nominations"
ON public.lead_nominations
FOR DELETE
TO authenticated
USING (is_approved(auth.uid()) AND auth.uid() = user_id);
