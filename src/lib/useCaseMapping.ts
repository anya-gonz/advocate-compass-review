import { mentionsIntegration, mentionsCompetitorDisplacement } from '@/types/leads';

export interface UseCaseCategory {
  keywords: string[];
  /** Keywords that require word-boundary matching to avoid false positives */
  boundaryKeywords?: string[];
  priority: number;
  color: string;
  /** If true, use custom matching logic instead of keyword matching */
  customMatcher?: boolean;
}

export const USE_CASE_CATEGORIES: Record<string, UseCaseCategory> = {
  'AI & AI Transformation': {
    keywords: ['artificial intelligence', 'machine learning', 'copilot', 'agentic', 'llm', 'cognitive', 'vertical ai', 'generative ai', 'gen ai', 'genai', 'ai-powered', 'ai powered', 'ai agent', 'ai assistant', 'ai model', 'ai workflow', 'ai integration', 'ai transformation', 'ai-first', 'ai first', 'ai feature', 'ai tool', 'ai capabilit', 'ai use', 'ai diagram', 'ai-driven', 'ai driven', 'chatgpt', 'claude', 'gemini', 'gpt-', 'sidekick', 'ai sidekick'],
    // These require word-boundary matching to avoid false positives (e.g., "available")
    boundaryKeywords: ['ai', 'rag'],
    priority: 1,
    color: 'bg-violet-500/15 text-violet-700 border-violet-500/30 dark:text-violet-300',
  },
  'Intelligent Insight Synthesis (Discovery)': {
    keywords: ['discovery', 'insight', 'insights', 'synthesis', 'synthesize', 'research', 'user research', 'customer research', 'interview', 'interviews', 'affinity', 'affinity mapping', 'pattern', 'themes', 'sense-making', 'sensemaking', 'qualitative', 'data synthesis', 'cluster', 'clustering', 'find patterns', 'analyze feedback', 'voice of customer', 'voc'],
    priority: 2,
    color: 'bg-teal-500/15 text-teal-700 border-teal-500/30 dark:text-teal-300',
  },
  'Strategic Alignment & Portfolio Management': {
    keywords: ['strategic alignment', 'strategy alignment', 'portfolio management', 'portfolio', 'okr', 'okrs', 'roadmap', 'roadmapping', 'prioritization', 'prioritize', 'planning', 'strategic planning', 'quarterly planning', 'annual planning', 'pi planning', 'program increment', 'cross-team alignment', 'cross team alignment', 'stakeholder alignment', 'executive alignment', 'north star', 'company strategy', 'business strategy', 'investment', 'resource allocation', 'big picture', 'leadership alignment'],
    priority: 3,
    color: 'bg-blue-500/15 text-blue-700 border-blue-500/30 dark:text-blue-300',
  },
  'TTV Compression': {
    keywords: ['time to value', 'ttv', 'onboarding', 'quick start', 'fast', 'speed', 'rapid', 'accelerate', 'used to', 'painful', 'easier', 'quicker', 'better way', 'now takes', 'before', 'previously'],
    priority: 5,
    color: 'bg-orange-500/15 text-orange-700 border-orange-500/30 dark:text-orange-300',
  },
  'Measured ROI': {
    keywords: ['roi', 'return on investment', 'savings', 'cost reduction', 'revenue', 'metrics', 'performance', 'growth', 'percent', '%', 'reduced', 'increased', 'saved', 'hours', 'days', 'weeks', 'effective', 'efficiency', 'optimize', 'optimization', 'improvement'],
    priority: 6,
    color: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
  },
  'Competitor Displacement': {
    keywords: [],
    customMatcher: true,
    priority: 7,
    color: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300',
  },
  'Integrations': {
    keywords: [],
    customMatcher: true,
    priority: 8,
    color: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:text-indigo-300',
  },
  'Sidekicks': {
    keywords: ['sidekick', 'ai sidekick', 'miro sidekick', 'ai assistant', 'ai copilot', 'copilot'],
    priority: 9,
    color: 'bg-fuchsia-500/15 text-fuchsia-700 border-fuchsia-500/30 dark:text-fuchsia-300',
  },
  'Flows': {
    keywords: [],
    customMatcher: true,
    priority: 10,
    color: 'bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300',
  },
};

export function getLeadCategories(lead: { primary_use_case: string | null; primary_marketing_tag?: string | null; potential_story_angle: string; verbatim_quote: string }): string[] {
  const textToSearch = [
    lead.primary_use_case || '',
    lead.potential_story_angle,
    lead.verbatim_quote,
  ].join(' ').toLowerCase();

  // For AI classification, only trust the customer's own words (quote + use case).
  // The marketing-generated story angle frequently injects "AI" language and
  // produces false positives, so it is excluded here.
  const aiTextToSearch = [
    lead.primary_use_case || '',
    lead.verbatim_quote,
  ].join(' ').toLowerCase();

  const matchedCategories: { name: string; priority: number }[] = [];

  for (const [categoryName, category] of Object.entries(USE_CASE_CATEGORIES)) {
    if (category.customMatcher) {
      if (categoryName === 'Integrations') {
        if (mentionsIntegration(lead as any)) {
          matchedCategories.push({ name: categoryName, priority: category.priority });
        }
      } else if (categoryName === 'Competitor Displacement') {
        if (mentionsCompetitorDisplacement(lead as any)) {
          matchedCategories.push({ name: categoryName, priority: category.priority });
        }
      } else if (categoryName === 'Flows') {
        if (lead.primary_marketing_tag === 'Flows') {
          matchedCategories.push({ name: categoryName, priority: category.priority });
        }
      }
      continue;
    }

    // AI-related categories must match only the customer's own words to avoid false positives.
    const isAiCategory = categoryName === 'AI & AI Transformation' || categoryName === 'Sidekicks';
    const searchText = isAiCategory ? aiTextToSearch : textToSearch;

    const hasSubstringMatch = category.keywords.some(keyword => searchText.includes(keyword));
    const hasBoundaryMatch = (category.boundaryKeywords || []).some(keyword => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'i');
      return regex.test(searchText);
    });
    if (hasSubstringMatch || hasBoundaryMatch) {
      matchedCategories.push({ name: categoryName, priority: category.priority });
    }
  }

  // Sort by priority (lower number = higher priority)
  return matchedCategories
    .sort((a, b) => a.priority - b.priority)
    .map(c => c.name);
}

export function getCategoryStyle(categoryName: string): string {
  return USE_CASE_CATEGORIES[categoryName]?.color || 'bg-muted text-muted-foreground border-border';
}
