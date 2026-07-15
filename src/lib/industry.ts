/**
 * Infer a company's industry vertical from its name (and optional use case) so
 * anonymized white-label attributions read "Strategist at Textiles & Apparel"
 * instead of a meaningless company-size label. Pure heuristic — no network call.
 */

// Well-known brands where the name alone doesn't reveal the vertical.
const KNOWN_BRANDS: Record<string, string> = {
  cisco: 'Technology',
  citrix: 'Technology',
  microsoft: 'Technology',
  google: 'Technology',
  oracle: 'Technology',
  salesforce: 'Technology',
  sap: 'Technology',
  ibm: 'Technology',
  sage: 'Software',
  'propeller aero': 'Technology',
  swissre: 'Insurance',
  'swiss re': 'Insurance',
  'choice hotels': 'Hospitality & Travel',
  'choice hotels international': 'Hospitality & Travel',
  'grupo boticário': 'Retail & Consumer Goods',
  'grupo boticario': 'Retail & Consumer Goods',
  wsaudiology: 'Healthcare',
  kegon: 'Consulting',
  cognizant: 'Consulting',
  accenture: 'Consulting',
  deloitte: 'Consulting',
  pwc: 'Consulting',
  nike: 'Retail & Consumer Goods',
  adidas: 'Retail & Consumer Goods',
};

// Keyword → industry rules, checked in order (first match wins).
const INDUSTRY_RULES: Array<[RegExp, string]> = [
  [/textil|apparel|fashion|garment|fabric|clothing|denim/i, 'a Textiles Company'],
  [/hotel|hospitalit|resort|airline|travel|tourism|cruise/i, 'Hospitality & Travel'],
  [/\bbank|capital|finance|financial|insur|invest|asset|wealth|fintech|credit/i, 'Financial Services'],
  [/health|pharma|medic|biotech|\bbio\b|hospital|clinic|\bcare\b|therapeut|diagnost/i, 'Healthcare'],
  [/retail|\bstore|\bshop|commerce|\bmart\b|consumer goods|cosmetic|grocery/i, 'Retail & Consumer Goods'],
  [/software|\btech\b|technolog|systems|digital|\bdata\b|\bcloud|\bapp\b|\bai\b|saas|cyber|semiconductor/i, 'Technology'],
  [/consult|advisory|agency|\bpartners\b|solutions/i, 'Consulting'],
  [/universit|\bschool|education|academ|college|\bedu\b|learning/i, 'Education'],
  [/manufactur|industr|factory|\bsteel|motors|automotive|machinery|equipment/i, 'Manufacturing'],
  [/media|entertain|studio|\bgames?\b|gaming|broadcast|publish|film/i, 'Media & Entertainment'],
  [/telecom|\bmobile\b|network|communicat|wireless/i, 'Telecommunications'],
  [/energy|\bpower\b|\boil\b|\bgas\b|solar|utilit|renewable|petrol/i, 'Energy & Utilities'],
  [/\bfood\b|beverage|restaurant|\bbrew|\bdairy|nutrition/i, 'Food & Beverage'],
  [/real estate|propert|realty|construction|\bbuild|architect|infrastructure/i, 'Real Estate & Construction'],
  [/\bgov\b|government|ministry|council|public sector|municipal|federal/i, 'Government & Public Sector'],
  [/logistic|shipping|transport|freight|\baero|aviation|supply chain|courier/i, 'Logistics & Transportation'],
  [/\bauto\b|vehicle|\bcar\b/i, 'Automotive'],
  [/agricultur|\bfarm|\bagri/i, 'Agriculture'],
  [/non[- ]?profit|charit|\bngo\b|foundation/i, 'Nonprofit'],
];

export function inferIndustry(company: string | null | undefined, useCase?: string | null): string | null {
  if (!company || !company.trim()) return null;
  const name = company.trim().toLowerCase();

  // Exact / contained known-brand match.
  for (const [brand, industry] of Object.entries(KNOWN_BRANDS)) {
    if (name === brand || name.includes(brand)) return industry;
  }

  const haystack = `${company} ${useCase ?? ''}`;
  for (const [pattern, industry] of INDUSTRY_RULES) {
    if (pattern.test(haystack)) return industry;
  }

  return null;
}
