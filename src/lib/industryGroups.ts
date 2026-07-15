import type { Lead } from '@/types/leads';

// High-level industry buckets used in the Industry filter.
export const INDUSTRY_GROUPS = [
  'Consumer Services',
  'Manufacturing / Design',
  'Tech / Software / Hardware',
  'Fashion / Retail',
  'PSP',
] as const;

export type IndustryGroup = typeof INDUSTRY_GROUPS[number];

// Map a free-form inferred_industry string to one of the high-level buckets.
export function getIndustryGroup(lead: Pick<Lead, 'inferred_industry'>): IndustryGroup | null {
  const raw = (lead.inferred_industry ?? '').toLowerCase();
  if (!raw) return null;

  const has = (...terms: string[]) => terms.some(t => raw.includes(t));

  // Tech / Software / Hardware
  if (has('software', 'technology', 'information technology', 'it ', 'saas', 'computer',
          'telecommunication', 'telecom', 'cyber', 'gaming', 'computer games', 'biotech',
          'electronics', 'hardware', 'cloud', 'data')) {
    return 'Tech / Software / Hardware';
  }

  // Fashion / Retail
  if (has('retail', 'consumer goods', 'fashion', 'apparel', 'clothing', 'textile',
          'food & beverage', 'food and beverage', 'cpg', 'e-commerce', 'ecommerce')) {
    return 'Fashion / Retail';
  }

  // Manufacturing / Design
  if (has('manufactur', 'design', 'architecture', 'automotive', 'industrial',
          'chemical', 'aerospace', 'construction', 'engineering', 'medical device',
          'arts & crafts', 'graphic design')) {
    return 'Manufacturing / Design';
  }

  // PSP — Professional Services Providers (consulting, agencies, finance, etc.)
  if (has('consult', 'professional services', 'agency', 'agencies', 'marketing',
          'accounting', 'financial', 'finance', 'bank', 'insurance', 'legal',
          'market research', 'human resources', 'real estate')) {
    return 'PSP';
  }

  // Consumer Services
  if (has('consumer services', 'hospitality', 'travel', 'tourism', 'airline',
          'media', 'entertainment', 'health & wellness', 'wellness', 'fitness',
          'publishing', 'nonprofit', 'logistics', 'transportation', 'education',
          'university', 'healthcare', 'pharmaceutical', 'energy', 'utilities',
          'government', 'public sector', 'agriculture')) {
    return 'Consumer Services';
  }

  return null;
}
