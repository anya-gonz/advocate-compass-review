UPDATE public.leads
SET is_whitelabeled = false
WHERE is_whitelabeled = true
  AND ((company IS NULL OR trim(company) = '') OR lead_name_position !~ '[–—,-]');