UPDATE public.leads SET primary_use_case = 'Diagramming & Visualization' WHERE primary_use_case IN ('Diagramming', 'Diagramming & Mapping');
UPDATE public.leads SET primary_use_case = 'Brainstorming & Ideation' WHERE primary_use_case IN ('Ideation & Workshops', 'Ideation & Brainstorming');
UPDATE public.leads SET primary_use_case = 'Process Mapping & Workflows' WHERE primary_use_case IN ('Process Mapping & Operations', 'Discovery & Process Mapping');
UPDATE public.leads SET primary_use_case = 'Product & Design' WHERE primary_use_case = 'Design';
UPDATE public.leads SET primary_use_case = 'Team Collaboration' WHERE primary_use_case = 'Collaboration & Engagement';