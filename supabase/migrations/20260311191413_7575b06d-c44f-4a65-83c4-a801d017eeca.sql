
-- Drop the restrictive policy that limits approved users to only updating their own nominations
DROP POLICY IF EXISTS "Approved users can update own nominations" ON public.lead_nominations;

-- Create a new policy allowing approved users to update any nomination (for website quote status management)
CREATE POLICY "Approved users can update nominations"
ON public.lead_nominations
FOR UPDATE
TO authenticated
USING (is_approved(auth.uid()))
WITH CHECK (is_approved(auth.uid()));
