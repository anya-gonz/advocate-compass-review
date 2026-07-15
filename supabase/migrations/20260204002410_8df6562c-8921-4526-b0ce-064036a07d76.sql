-- Create app_role enum type
CREATE TYPE public.app_role AS ENUM ('admin', 'pending', 'approved');

-- Create user_roles table
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create leads table
CREATE TABLE public.leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Identity
    lead_name_position TEXT,
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    functional_role TEXT,
    
    -- Company Info
    company TEXT,
    
    -- Scoring & Priority
    seniority TEXT CHECK (seniority IN ('Junior', 'Mid-level', 'Senior')),
    priority TEXT CHECK (priority IN ('Strong', 'Medium', 'Weak')),
    
    -- Use Case & Marketing
    primary_use_case TEXT,
    primary_marketing_tag TEXT,
    
    -- Content Potential
    potential_story_angle TEXT NOT NULL,
    verbatim_quote TEXT NOT NULL,
    case_study_candidate BOOLEAN DEFAULT false,
    video_worthy BOOLEAN DEFAULT false,
    
    -- Source Tracking
    source TEXT NOT NULL DEFAULT 'sidekick' CHECK (source IN ('sidekick', 'gong', 'both')),
    source_detail TEXT,
    review_link TEXT,
    gong_link TEXT,
    tone TEXT,
    
    -- Preserved Gong Data
    gong_verbatim_quote TEXT,
    gong_story_angle TEXT,
    
    -- Sync Metadata
    miro_row_id TEXT,
    synced_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on leads
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role = _role
    )
$$;

-- Create helper function to check if user is approved (approved OR admin)
CREATE OR REPLACE FUNCTION public.is_approved(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role IN ('approved', 'admin')
    )
$$;

-- RLS Policies for user_roles
CREATE POLICY "Users can view their own role"
    ON public.user_roles
    FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
    ON public.user_roles
    FOR SELECT
    USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can manage roles"
    ON public.user_roles
    FOR ALL
    USING (public.has_role(auth.uid(), 'admin'))
    WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for leads
CREATE POLICY "Approved users can view leads"
    ON public.leads
    FOR SELECT
    USING (public.is_approved(auth.uid()));

-- Create trigger function to auto-assign pending role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'pending');
    RETURN NEW;
END;
$$;

-- Create trigger on auth.users
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();