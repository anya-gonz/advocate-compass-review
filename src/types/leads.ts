export type Priority = 'Strong' | 'Medium' | 'Weak';
export type Seniority = 'Junior' | 'Mid-level' | 'Senior' | 'Senior/Decision-Adjacent' | 'Individual Contributor' | 'Not specified';
export type CompanySize = 'Enterprise' | 'Mid-market' | 'Small-business';
export type Source = 'sidekick' | 'gong' | 'both' | 'trustradius' | 'g2';
export type Geo = 'AMER' | 'EMEA' | 'APAC' | 'LATAM' | 'Unknown';
export const GEO_OPTIONS: Geo[] = ['AMER', 'EMEA', 'APAC', 'LATAM', 'Unknown'];
export type AppRole = 'admin' | 'pending' | 'approved';

export interface Lead {
  id: string;
  lead_name_position: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  functional_role: string | null;
  company: string | null;
  company_size: CompanySize | null;
  seniority: Seniority | null;
  priority: Priority | null;
  primary_use_case: string | null;
  primary_marketing_tag: string | null;
  potential_story_angle: string;
  verbatim_quote: string;
  case_study_candidate: boolean;
  video_worthy: boolean;
  source: Source;
  source_detail: string | null;
  review_link: string | null;
  gong_link: string | null;
  tone: string | null;
  gong_verbatim_quote: string | null;
  gong_story_angle: string | null;
  linkedin_url: string | null;
  miro_row_id: string | null;
  geo: Geo | null;
  is_anonymous: boolean;
  review_is_private: boolean;
  is_whitelabeled?: boolean;
  is_reference_candidate?: boolean;
  inferred_industry?: string | null;
  synced_at: string;
  created_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

export const FUNCTIONAL_ROLE_FILTERS = ['Engineering', 'Product Management', 'Project Management', 'Design', 'IT'] as const;
export type FunctionalRoleFilter = typeof FUNCTIONAL_ROLE_FILTERS[number];

export interface LeadFilters {
  search: string;
  source: 'all' | 'sidekick' | 'gong';
  sources: Source[];
  useCategories: string[];
  primaryUseCases: string[];
  companySizes: CompanySize[];
  seniorities: Seniority[];
  priorities: Priority[];
  functionalRoles: FunctionalRoleFilter[];
  geos: Geo[];
  industries: string[];
  thisWeekOnly: boolean;
  integrationsOnly: boolean;
}

export const DEFAULT_FILTERS: LeadFilters = {
  search: '',
  source: 'all',
  sources: [],
  useCategories: [],
  primaryUseCases: [],
  companySizes: [],
  seniorities: [],
  priorities: ['Strong', 'Medium'], // Weak unchecked by default
  functionalRoles: [],
  geos: [],
  industries: [],
  thisWeekOnly: false,
  integrationsOnly: false,
};

// Integration tool keywords for filtering leads that mention using Miro with other tools
const INTEGRATION_KEYWORDS = [
  'jira', 'confluence', 'slack', 'asana', 'trello', 'monday.com',
  'notion', 'microsoft teams', 'microsoft 365', 'sharepoint', 'azure devops',
  'google workspace', 'google docs', 'google sheets', 'google drive',
  'github', 'gitlab', 'zapier', 'power automate', 'servicenow',
  'salesforce', 'hubspot', 'airtable', 'clickup', 'linear',
  'smartsheet', 'webex', 'zeplin',
];

// Phrases that indicate competitive displacement, NOT integration
const DISPLACEMENT_PATTERNS = [
  /\breplac(e[ds]?|ing)\b/i,
  /\bswitch(ed|ing)?\s+(from|to)\b/i,
  /\binstead\s+of\b/i,
  /\bmigrat(e[ds]?|ing|ion)\b/i,
  /\bmov(e[ds]?|ing)\s+(from|away)\b/i,
  /\bchose\s+\w+\s+over\b/i,
  /\bditch(ed|ing)?\b/i,
  /\bdropp(ed|ing)?\b/i,
  /\bused\s+to\s+(do|use)\b/i,
  /\bnow\s+(I|we)\s+(do|use)\b/i,
  /\bconsolidat/i,
];

export const mentionsIntegration = (lead: Pick<Lead, 'verbatim_quote' | 'potential_story_angle'> & { primary_use_case?: string | null; primary_marketing_tag?: string | null }): boolean => {
  const text = `${lead.verbatim_quote} ${lead.potential_story_angle} ${lead.primary_use_case || ''} ${lead.primary_marketing_tag || ''}`.toLowerCase();
  
  return INTEGRATION_KEYWORDS.some(kw => {
    const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (!regex.test(text)) return false;
    
    // Check if this keyword appears in a displacement context
    // Look at the sentence containing the keyword for displacement language
    const sentences = text.split(/[.!?;]/);
    const matchingSentences = sentences.filter(s => regex.test(s));
    
    // If all mentions of this tool are in displacement contexts, it's not a true integration
    const hasNonDisplacementMention = matchingSentences.some(sentence => {
      return !DISPLACEMENT_PATTERNS.some(dp => dp.test(sentence));
    });
    
    return hasNonDisplacementMention;
  });
};

// Competitor/design tools — NOT true integrations
const COMPETITOR_TOOLS = [
  'lucidchart', 'lucidspark', 'mural', 'whimsical', 'figjam',
  'conceptboard', 'stormboard', 'bluescape',
  'figma', 'sketch', 'adobe xd', 'invision',
  'illustrator',
];

// Also filter out leads that only mention competitor tools in displacement context
export const mentionsCompetitorDisplacement = (lead: Lead): boolean => {
  const text = `${lead.verbatim_quote} ${lead.potential_story_angle}`.toLowerCase();
  return COMPETITOR_TOOLS.some(comp => text.includes(comp)) && 
    DISPLACEMENT_PATTERNS.some(dp => dp.test(text));
};

// Get start of current week (Sunday)
export const getWeekStart = (date: Date = new Date()): Date => {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sunday
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Check if a lead was added this week
export const isNewThisWeek = (lead: Lead): boolean => {
  const weekStart = getWeekStart();
  const createdAt = new Date(lead.created_at);
  return createdAt >= weekStart;
};

// AI/Innovation keywords — high-signal themes that qualify even Small-business leads
const AI_INNOVATION_KEYWORDS = [
  /\bai\b/i, /\bartificial intelligence\b/i,
  /\bai sidekick/i, /\bsidekick/i,
  /\bai workflow/i, /\bai innovation/i,
  /\bproduct acceleration/i,
  /\bbusiness acceleration/i,
];

// Broader strategic keywords (used for Enterprise/Mid-market qualification)
const STRATEGIC_KEYWORDS = [
  ...AI_INNOVATION_KEYWORDS,
  /\bmiro insight/i, /\binsight/i,
  /\bworkflow/i,
  /\bprototyp/i, /\bwireframe/i, /\bdrag.and.drop/i, /\bui.?\/?\s*ux/i,
  /\bcompetitor/i, /\bswitch(?:ed|ing)?\s+from\b/i, /\breplace[ds]?\b/i,
  /\bvs\.?\b/i, /\bover\s+\w+\b/i, // "chose Miro over X"
  /\broi\b/i, /\bcost\s*(reduction|saving)/i, /\bgrowth\b/i,
  /\d+\s*%/, /\d+x\b/i, // metrics inline
];

export const hasAIInnovationKeywords = (lead: Lead): boolean => {
  const textToCheck = `${lead.verbatim_quote} ${lead.potential_story_angle} ${lead.primary_use_case || ''} ${lead.primary_marketing_tag || ''}`.toLowerCase();
  return AI_INNOVATION_KEYWORDS.some(pattern => pattern.test(textToCheck));
};

export const hasStrategicKeywords = (lead: Lead): boolean => {
  const textToCheck = `${lead.verbatim_quote} ${lead.potential_story_angle} ${lead.primary_use_case || ''}`.toLowerCase();
  return STRATEGIC_KEYWORDS.some(pattern => pattern.test(textToCheck));
};

export const isDiamondLead = (lead: Lead): boolean => {
  // Junior-level leads are never Diamond, regardless of other signals
  if (lead.seniority === 'Junior') return false;
  
  const isStrongSenior = lead.priority === 'Strong' && 
    (lead.seniority === 'Senior' || lead.seniority === 'Senior/Decision-Adjacent');
  
  // Enterprise requires Strong priority, metrics, or strategic keywords backed by a known seniority
  // (generic "workflow"-type matches on Not-specified seniority + Medium priority don't qualify)
  const hasKnownSeniority = lead.seniority === 'Senior' ||
    lead.seniority === 'Senior/Decision-Adjacent' ||
    lead.seniority === 'Mid-level';
  const isEnterpriseWithSignal = lead.company_size === 'Enterprise' &&
    (lead.priority === 'Strong' || hasMetrics(lead) || (hasStrategicKeywords(lead) && hasKnownSeniority));
  
  // Mid-market with strong thematic content (strategic keywords + metrics or Strong priority)
  const isMidMarketWithStrongContent = lead.company_size === 'Mid-market' && 
    hasStrategicKeywords(lead) && (hasMetrics(lead) || lead.priority === 'Strong');
  
  // Small-business only qualifies with AI/innovation themes (not generic strategic keywords)
  const isSmallBusinessWithAI = lead.company_size === 'Small-business' && 
    lead.priority === 'Strong' && hasAIInnovationKeywords(lead) &&
    (lead.seniority === 'Senior' || lead.seniority === 'Senior/Decision-Adjacent');
  
  return isStrongSenior || isEnterpriseWithSignal || isMidMarketWithStrongContent || isSmallBusinessWithAI;
};

// Check if a lead has quantifiable metrics (stats, percentages, time savings)
export const hasMetrics = (lead: Lead): boolean => {
  const textToCheck = `${lead.verbatim_quote} ${lead.potential_story_angle}`.toLowerCase();
  
  // Patterns for quantifiable metrics
  const metricPatterns = [
    /\d+\s*%/,                    // percentages: 50%, 20 %
    /\d+\s*percent/i,             // "50 percent"
    /\d+x\b/i,                    // multipliers: 2x, 10x
    /\b(save[ds]?|cut[s]?|reduc\w+|decreas\w+|increas\w+|improv\w+|eliminat\w+|free[ds]?\s+up)\s+\d+\s*(hours?|days?|weeks?|minutes?|months?)/i,  // time savings: "saved 3 hours"
    /\d+\s*(hours?|days?|weeks?|minutes?|months?)\s*(less|fewer|faster|quicker|saved|reduction)/i,  // "2 hours faster"
    /from\s+\d+\s*(hours?|days?|weeks?|minutes?|months?)\s+to\s+\d+/i,  // "from 10 hours to 2"
    /\b(half|twice|triple|double)\b/i,  // relative multipliers
    /\b(reduce|decrease|increase|save|cut)\w*\s+\d+/i,  // "reduced 50", "saved 3"
    /\d+\s*(fewer|less|more)\b/i,  // "5 fewer", "10 more"
    /from\s+\d+.*to\s+\d+/i,      // "from 10 to 2"
    /\$\d+/,                       // dollar amounts
    /roi\b/i,                      // ROI mentions
  ];
  
  return metricPatterns.some(pattern => pattern.test(textToCheck));
};

// Simple heuristic: detect if text is likely non-English based on character patterns
export const isLikelyNonEnglish = (text: string): boolean => {
  if (!text || text.length < 20) return false;
  
  // Count characters outside basic Latin range (excluding common punctuation/numbers)
  const nonLatinChars = text.replace(/[\x00-\x7F]/g, '').length;
  const ratio = nonLatinChars / text.length;
  
  // If >15% non-ASCII characters, likely non-English
  if (ratio > 0.15) return true;
  
  // Check for common non-English language patterns (Portuguese, Spanish, French, German, etc.)
  const nonEnglishPatterns = [
    /\b(não|também|muito|para|como|mais|pode|está|são|uma|com|das|dos|pela|pelo)\b/i, // Portuguese
    /\b(también|puede|está|pero|como|más|para|tiene|mejor|sobre|todo|hace)\b/i, // Spanish
    /\b(aussi|peut|mais|avec|pour|dans|sont|très|cette|nous|leur|faire)\b/i, // French
    /\b(auch|aber|oder|nicht|kann|sehr|wird|haben|diese|einen|über)\b/i, // German
  ];
  
  const matchCount = nonEnglishPatterns.filter(p => p.test(text)).length;
  return matchCount >= 2; // Multiple language patterns matched
};

// Score a lead for Diamond priority (higher = better)
export const getDiamondScore = (lead: Lead): number => {
  let score = 0;
  
  // Metrics are the highest priority
  if (hasMetrics(lead)) score += 100;
  
  // Strategic keywords (AI, workflows, competitor wins, etc.)
  if (hasStrategicKeywords(lead)) score += 40;
  
  // Enterprise accounts
  if (lead.company_size === 'Enterprise') score += 50;
  
  // Senior decision makers
  if (lead.seniority === 'Senior' || lead.seniority === 'Senior/Decision-Adjacent') score += 30;
  
  // Strong priority
  if (lead.priority === 'Strong') score += 20;
  
  // Video-worthy leads
  if (lead.video_worthy) score += 10;
  
  // Case study candidates
  if (lead.case_study_candidate) score += 10;
  
  return score;
};
