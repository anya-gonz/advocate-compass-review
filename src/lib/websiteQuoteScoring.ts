import type { Lead } from '@/types/leads';
import { hasMetrics, hasStrategicKeywords } from '@/types/leads';

/**
 * Score a lead for website quote strength based on the Website Quote Selection Framework.
 * Higher score = stronger candidate.
 */
export function getWebsiteQuoteScore(lead: Lead): number {
  let score = 0;

  // --- Role tier ---
  const role = (lead.functional_role ?? '').toLowerCase();
  const tier1Roles = ['engineering', 'product management', 'product operations', 'design'];
  const tier2Roles = ['customer success', 'marketing', 'it'];
  if (tier1Roles.some(r => role.includes(r))) score += 60;
  else if (tier2Roles.some(r => role.includes(r))) score += 25;

  // Seniority boost (VP+ = tier 1)
  const seniority = lead.seniority ?? '';
  if (seniority === 'Senior/Decision-Adjacent') score += 40;
  else if (seniority === 'Senior') score += 30;

  // --- Company tier ---
  if (lead.company_size === 'Enterprise') score += 50;
  else if (lead.company_size === 'Mid-market') score += 20;

  // --- Topic tier ---
  const text = `${lead.verbatim_quote} ${lead.potential_story_angle} ${lead.primary_use_case ?? ''}`.toLowerCase();
  const tier1Topics = [/\bai\b/, /\bworkflow/i, /\bprototyp/i, /\bwireframe/i, /\bengage/i, /\binsight/i, /\benterprise license/i, /\broi\b/i, /\bgrowth\b/i, /\d+\s*%/, /\d+x\b/i];
  if (tier1Topics.some(p => p.test(text))) score += 40;

  // --- Content quality ---
  if (hasMetrics(lead)) score += 30;
  if (hasStrategicKeywords(lead)) score += 15;

  // Priority
  if (lead.priority === 'Strong') score += 20;
  else if (lead.priority === 'Medium') score += 5;

  return score;
}
