-- Add unique constraint on miro_row_id for upsert support
CREATE UNIQUE INDEX IF NOT EXISTS leads_miro_row_id_unique ON public.leads (miro_row_id) WHERE miro_row_id IS NOT NULL;