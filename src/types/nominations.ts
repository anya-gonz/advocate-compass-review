export const NOMINATION_TYPES = [
  'Website Quote',
  'White-label',
] as const;

export type NominationType = typeof NOMINATION_TYPES[number];

export type WebsiteQuoteStatus = 'approved' | 'on_website' | 'not_pursuing' | null;

export interface LeadNomination {
  id: string;
  lead_id: string;
  user_id: string;
  nomination_type: NominationType;
  created_at: string;
  website_quote_status?: WebsiteQuoteStatus;
  curated_quote?: string | null;
  linkedin_url?: string | null;
}
