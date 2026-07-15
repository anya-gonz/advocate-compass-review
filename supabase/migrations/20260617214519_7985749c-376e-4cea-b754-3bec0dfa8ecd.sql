UPDATE public.leads l SET inferred_industry = s.industry
FROM public.company_industry_staging s
WHERE l.company = s.company AND l.is_whitelabeled = true;
DROP TABLE public.company_industry_staging;