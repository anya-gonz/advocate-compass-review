CREATE TABLE public.review_enrich_staging (
  link text PRIMARY KEY,
  verbatim text,
  rating text,
  stats boolean,
  rubric int,
  qualifies boolean
);
GRANT ALL ON public.review_enrich_staging TO service_role;
ALTER TABLE public.review_enrich_staging ENABLE ROW LEVEL SECURITY;