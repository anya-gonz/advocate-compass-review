import type { Lead } from '@/types/leads';
import { hasAIInnovationKeywords, hasMetrics, hasStrategicKeywords } from '@/types/leads';

/**
 * Customer Story Quality Rubric (Miro FY27 — Community & Customer Marketing).
 *
 * We answer the practical question per lead: "Does this fit the customer story
 * rubric?" — and, crucially, we still flag a strong quote even when there is NO
 * AI angle, because a great quote is worth keeping regardless of Gate 1.
 */

export type RubricVerdict =
  | 'ai-innovation' // Gate 1 pass — the headline customer-marketing story
  | 'strong-no-ai' // No AI angle, but a genuinely strong, usable quote
  | 'usable' // Decent quote, weaker proof — keep as a quote card
  | 'weak'; // Doesn't clear the bar

export interface RubricResult {
  verdict: RubricVerdict;
  /** Gate 1: AI Innovation Anchor */
  fitsAiAnchor: boolean;
  /** Independent of AI: is the quote itself strong? */
  hasStrongQuote: boolean;
  /** Gate 2: which narrative track the story maps to */
  track: 'Product Acceleration' | 'Business Acceleration' | null;
  label: string;
  reasons: string[];
}

// Collaboration / cross-functional terms — high story value per the framework.
const COLLAB_PATTERNS = [
  /collaborat/i,
  /cross[- ]functional/i,
  /workshop/i,
  /brainstorm/i,
  /align/i,
  /facilitat/i,
  /retrospective/i,
  /planning/i,
  /async/i,
  /feedback loop/i,
  /stakeholder/i,
  /remote/i,
  /workflow/i,
];

const BUSINESS_PATTERNS = [
  /\broi\b/i,
  /\bgrowth\b/i,
  /revenue/i,
  /cost/i,
  /time[- ]to[- ]value/i,
  /scal/i,
  /efficien/i,
  /productivity/i,
  /\bsave[ds]?\b/i,
  /\d+\s*%/,
];

// Generic, say-nothing praise that adds no story value on its own.
const GENERIC_PRAISE = [
  /easy to use/i,
  /user[- ]friendly/i,
  /intuitive/i,
  /love (?:miro|it|this)/i,
  /great (?:tool|product|app|platform)/i,
  /\bawesome\b/i,
  /\bamazing\b/i,
  /highly recommend/i,
  /works? (?:great|well)/i,
  /best (?:tool|app|platform)/i,
  /doesn'?t require (?:extensive )?training/i,
  /\bfree\b/i,
  /positive impact/i,
  /\bsimple\b/i,
  /nice (?:tool|interface)/i,
];

// Concrete, specific activities / outcomes that give a quote real substance.
const SUBSTANCE_PATTERNS = [
  /\bpi planning\b/i,
  /\bsprint/i,
  /\bscrum\b/i,
  /\bagile\b/i,
  /\bretrospective/i,
  /\bbacklog/i,
  /\broadmap/i,
  /\bblueprint/i,
  /\bdiscovery\b/i,
  /\buser research/i,
  /\bjourney map/i,
  /\bwireframe/i,
  /\bprototyp/i,
  /\bonboarding/i,
  /\bworkflow/i,
  /\bworkshop/i,
  /\bbreakout/i,
  /\bdesign system/i,
  /\bcross[- ]functional/i,
  /\bintegrat/i,
  /\bjira\b/i,
  /\bmigrat/i,
  /\bgovernance/i,
  /\bdependenc/i,
  /\bsingle source of truth/i,
  /\bdiagram/i,
];

/**
 * Boring-quote detector. A white-label review is worth showing only if it says
 * something concrete — it has hard metrics, OR at least two specific activities/
 * outcomes that aren't just generic praise. Pure "I love Miro, it's easy to use"
 * style reviews are filtered out.
 */
export function isSubstantiveQuote(lead: Lead): boolean {
  const quote = (lead.verbatim_quote ?? '').trim();
  if (quote.length < 60) return false;

  if (hasMetrics(lead)) return true;

  const text = `${quote} ${lead.potential_story_angle}`.toLowerCase();
  const specificHits = SUBSTANCE_PATTERNS.filter((p) => p.test(text)).length;
  const praiseHits = GENERIC_PRAISE.filter((p) => p.test(text)).length;

  // Needs at least two concrete signals, and shouldn't be dominated by praise.
  return specificHits >= 2 && specificHits > praiseHits;
}



export function evaluateCustomerStory(lead: Lead): RubricResult {
  const text = `${lead.verbatim_quote} ${lead.potential_story_angle}`.toLowerCase();
  const reasons: string[] = [];

  // --- Gate 1: AI Innovation Anchor ---
  const fitsAiAnchor = hasAIInnovationKeywords(lead);
  if (fitsAiAnchor) reasons.push('AI / collaborative-AI workflow signal present');

  // --- Quote strength (works even without AI) ---
  const metrics = hasMetrics(lead);
  const strategic = hasStrategicKeywords(lead);
  const collab = COLLAB_PATTERNS.some((p) => p.test(text));
  const longEnough = lead.verbatim_quote.trim().length >= 120;

  if (metrics) reasons.push('Concrete metrics / hard ROI');
  if (collab) reasons.push('Cross-functional collaboration language');
  if (strategic) reasons.push('Strategic / outcome keywords');

  const qualitySignals = [metrics, collab, strategic, longEnough].filter(Boolean).length;
  const hasStrongQuote = metrics || (collab && longEnough) || (strategic && longEnough) || qualitySignals >= 3;

  // --- Gate 2: Narrative track ---
  let track: RubricResult['track'] = null;
  if (hasStrongQuote || fitsAiAnchor) {
    const businessLean = BUSINESS_PATTERNS.some((p) => p.test(text));
    track = businessLean ? 'Business Acceleration' : 'Product Acceleration';
  }

  // --- Verdict ---
  let verdict: RubricVerdict;
  let label: string;
  if (fitsAiAnchor && hasStrongQuote) {
    verdict = 'ai-innovation';
    label = 'Fits rubric — AI Innovation';
  } else if (fitsAiAnchor) {
    verdict = 'ai-innovation';
    label = 'Fits rubric — AI angle';
  } else if (hasStrongQuote) {
    verdict = 'strong-no-ai';
    label = 'No AI angle — strong quote';
  } else if (qualitySignals >= 1) {
    verdict = 'usable';
    label = 'Usable quote — weaker proof';
  } else {
    verdict = 'weak';
    label = 'Weak — needs review';
  }

  return { verdict, fitsAiAnchor, hasStrongQuote, track, label, reasons };
}
