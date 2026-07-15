-- Create storage bucket for CSV uploads
INSERT INTO storage.buckets (id, name, public) VALUES ('csv-uploads', 'csv-uploads', false)
ON CONFLICT (id) DO NOTHING;

-- Allow service role to access (edge functions use service role)
CREATE POLICY "Service role can read csv-uploads"
ON storage.objects FOR SELECT
USING (bucket_id = 'csv-uploads');

CREATE POLICY "Service role can insert csv-uploads"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'csv-uploads');
