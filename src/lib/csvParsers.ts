// CSV parsing utilities for different review formats

export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  
  return result;
}

export function normalizeCompanySize(size: string): 'Enterprise' | 'Mid-market' | 'Small-business' {
  if (!size) return 'Small-business';
  
  const s = size.toLowerCase().replace(/,/g, '');

  // Try to extract the first number and classify by employee count tiers:
  // Small-business: 1-199, Mid-market: 200-1000, Enterprise: 1001+
  const countMatch = s.match(/(\d+)/);
  if (countMatch) {
    const num = parseInt(countMatch[1], 10);
    if (num >= 1001) return 'Enterprise';
    if (num >= 200) return 'Mid-market';
    return 'Small-business';
  }

  // Keyword fallbacks
  if (s.includes('enterprise') || s.includes('large')) return 'Enterprise';
  if (s.includes('mid') || s.includes('medium')) return 'Mid-market';
  if (s.includes('small') || s.includes('fewer') || s.includes('myself')) return 'Small-business';
  
  return 'Small-business';
}

export interface ParsedLead {
  first_name: string;
  last_name: string | null;
  lead_name_position: string;
  functional_role: string | null;
  company: string | null;
  company_size: 'Enterprise' | 'Mid-market' | 'Small-business';
  seniority: 'Senior' | 'Senior/Decision-Adjacent' | 'Mid-level' | 'Junior' | 'Individual Contributor' | 'Not specified' | null;
  priority: 'Strong' | 'Medium' | 'Weak' | null;
  email: string | null;
  review_link: string | null;
  verbatim_quote: string;
  potential_story_angle: string;
  source: string;
  source_detail: string;
  primary_use_case: string | null;
  primary_marketing_tag: string | null;
}

// Classify seniority from job title
export function classifySeniority(jobTitle: string | null): ParsedLead['seniority'] {
  if (!jobTitle) return 'Not specified';
  
  const title = jobTitle.toLowerCase();
  
  // Senior/Decision-Adjacent: C-suite, VP, Director, Head, Principal
  if (/\b(ceo|cto|cfo|cio|coo|chief|president|founder|owner)\b/.test(title)) {
    return 'Senior/Decision-Adjacent';
  }
  if (/\b(vp|vice president|director|head of|principal|partner)\b/.test(title)) {
    return 'Senior/Decision-Adjacent';
  }
  
  // Senior: Senior titles, Lead, Manager, Architect
  if (/\b(senior|sr\.?|lead|manager|architect|staff)\b/.test(title)) {
    return 'Senior';
  }
  
  // Mid-level: Standard professional titles
  if (/\b(consultant|analyst|engineer|developer|designer|specialist|coordinator)\b/.test(title)) {
    return 'Mid-level';
  }
  
  // Junior: Junior, Associate, Entry-level, Intern
  if (/\b(junior|jr\.?|associate|entry|intern|trainee|assistant)\b/.test(title)) {
    return 'Junior';
  }
  
  // Individual Contributor for other roles
  if (/\b(owner|operator|freelancer|contractor|self-employed)\b/.test(title)) {
    return 'Individual Contributor';
  }
  
  return 'Not specified';
}

// Classify priority based on quote quality and indicators
export function classifyPriority(
  quote: string,
  companySize: 'Enterprise' | 'Mid-market' | 'Small-business',
  seniority: ParsedLead['seniority']
): 'Strong' | 'Medium' | 'Weak' {
  const text = quote.toLowerCase();
  
  // Strong indicators: quantifiable metrics, ROI, time savings
  const strongPatterns = [
    /\d+\s*%/,                           // percentages
    /\d+x\b/i,                           // multipliers
    /\d+\s*(hours?|days?|weeks?|minutes?|months?)/i,  // time savings
    /\b(half|twice|triple|double)\b/i,   // relative multipliers
    /from\s+\d+.*to\s+\d+/i,             // before/after numbers
    /\$\d+/,                              // dollar amounts
    /\broi\b/i,                           // ROI mentions
    /reduced?\s+(by\s+)?\d+/i,           // reductions
    /saved?\s+\d+/i,                     // savings
  ];
  
  const hasStrongIndicators = strongPatterns.some(pattern => pattern.test(text));
  
  // Medium indicators: transformation language, efficiency gains
  const mediumPatterns = [
    /\bused to\b.*\bnow\b/i,             // before/after story
    /\btransform/i,                       // transformation
    /\bstreamline/i,                      // efficiency
    /\bgame.?changer\b/i,                // strong endorsement
    /\befficienc/i,                       // efficiency
    /\bproductiv/i,                       // productivity
    /\bcollaborat/i,                      // collaboration (key for Miro)
  ];
  
  const hasMediumIndicators = mediumPatterns.some(pattern => pattern.test(text));
  
  // Score based on indicators + profile
  let score = 0;
  
  if (hasStrongIndicators) score += 3;
  if (hasMediumIndicators) score += 1;
  if (companySize === 'Enterprise') score += 2;
  if (seniority === 'Senior' || seniority === 'Senior/Decision-Adjacent') score += 1;
  if (quote.length > 300) score += 1; // Longer quotes often have more substance
  
  if (score >= 4) return 'Strong';
  if (score >= 2) return 'Medium';
  return 'Weak';
}

// Detect CSV format based on headers
export type CSVFormat = 'miro_export' | 'trustradius_review_text' | 'trustradius_simple' | 'g2_export' | 'unknown';

export function detectCSVFormat(headers: string[]): CSVFormat {
  // Normalize to spaces so detection works whether headers use spaces or underscores
  const headerStr = headers.join(',').toLowerCase().replace(/_/g, ' ');
  
  // TrustRadius review_text format (multi-row per review)
  if (headerStr.includes('review id') && headerStr.includes('question title') && headerStr.includes('response')) {
    return 'trustradius_review_text';
  }
  
  // G2 Review Export format (check before miro_export — G2 has more specific headers)
  if (headerStr.includes('star rating') && headerStr.includes('likely to recommend') && headerStr.includes('review link')) {
    return 'g2_export';
  }
  
  // Miro Review Export format
  if (headerStr.includes('survey response id') && headerStr.includes('what do you like best')) {
    return 'miro_export';
  }
  
  // Simple TrustRadius/G2 format
  if (headerStr.includes('review_link') || headerStr.includes('user_name')) {
    return 'trustradius_simple';
  }
  
  return 'unknown';
}

// Parse TrustRadius review_text format (multiple rows per review)
export function parseTrustRadiusReviewText(lines: string[], headers: string[]): ParsedLead[] {
  // Find column indices
  const getIndex = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.toLowerCase().includes(name.toLowerCase()));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const reviewIdIdx = getIndex(['review id']);
  const ratingIdx = getIndex(['rating']);
  const linkIdx = getIndex(['link']);
  const firstNameIdx = getIndex(['first name']);
  const lastNameIdx = getIndex(['last name']);
  const industryIdx = getIndex(['industry']);
  const jobTitleIdx = getIndex(['job title']);
  const companyNameIdx = getIndex(['company name']);
  const companySizeIdx = getIndex(['company size']);
  const questionTitleIdx = getIndex(['question title']);
  const responseIdx = getIndex(['response']);
  const followupResponseIdx = getIndex(['followup response']);

  // Group rows by Review ID
  const reviewMap = new Map<string, {
    reviewId: string;
    rating: string;
    link: string;
    firstName: string;
    lastName: string;
    industry: string;
    jobTitle: string;
    companyName: string;
    companySize: string;
    responses: { questionTitle: string; response: string; followupResponse: string }[];
  }>();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    
    const values = parseCSVLine(line);
    const reviewId = values[reviewIdIdx] || '';
    
    if (!reviewId) continue;
    
    if (!reviewMap.has(reviewId)) {
      reviewMap.set(reviewId, {
        reviewId,
        rating: values[ratingIdx] || '',
        link: values[linkIdx] || '',
        firstName: values[firstNameIdx] || '',
        lastName: values[lastNameIdx] || '',
        industry: values[industryIdx] || '',
        jobTitle: values[jobTitleIdx] || '',
        companyName: values[companyNameIdx] || '',
        companySize: values[companySizeIdx] || '',
        responses: [],
      });
    }
    
    const review = reviewMap.get(reviewId)!;
    const questionTitle = values[questionTitleIdx] || '';
    const response = values[responseIdx] || '';
    const followupResponse = values[followupResponseIdx] || '';
    
    if (response || followupResponse) {
      review.responses.push({ questionTitle, response, followupResponse });
    }
  }

  // Convert grouped reviews to leads
  const leads: ParsedLead[] = [];
  
  for (const review of reviewMap.values()) {
    // Skip verified/anonymous users without real names
    if (review.firstName === 'Verified' || review.companyName === 'Verified User') {
      continue;
    }
    
    // Skip low ratings
    const rating = parseInt(review.rating);
    if (rating < 7) continue;
    
    // Find the best quote - prioritize Product Usage, Likelihood to Recommend, ROI
    let bestQuote = '';
    let storyAngle = '';
    const priorityQuestions = [
      'Product Usage',
      'Likelihood to Recommend',
      'Return on Investment',
      'Miro Tool Usage',
      'Miro Reduced Tool Overload',
      'Things done well'
    ];
    
    for (const priority of priorityQuestions) {
      const match = review.responses.find(r => r.questionTitle.includes(priority));
      if (match) {
        const quote = match.followupResponse || match.response;
        if (quote && quote.length > bestQuote.length) {
          bestQuote = quote;
          storyAngle = match.questionTitle;
        }
      }
    }
    
    // If no priority match, use the longest response
    if (!bestQuote) {
      for (const resp of review.responses) {
        const quote = resp.followupResponse || resp.response;
        if (quote && quote.length > bestQuote.length) {
          bestQuote = quote;
          storyAngle = resp.questionTitle;
        }
      }
    }
    
    // Skip if no meaningful quote
    if (!bestQuote || bestQuote.length < 50) continue;
    
    // Clean up HTML tags
    bestQuote = bestQuote.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    
    // Determine use case from industry/responses
    let primaryUseCase = null;
    const quoteText = bestQuote.toLowerCase();
    
    if (quoteText.includes('brainstorm') || quoteText.includes('ideation')) {
      primaryUseCase = 'Brainstorming & Ideation';
    } else if (quoteText.includes('workshop') || quoteText.includes('facilitation')) {
      primaryUseCase = 'Workshops & Facilitation';
    } else if (quoteText.includes('project') || quoteText.includes('planning')) {
      primaryUseCase = 'Project Planning';
    } else if (quoteText.includes('diagram') || quoteText.includes('flowchart') || quoteText.includes('architecture')) {
      primaryUseCase = 'Diagramming';
    } else if (quoteText.includes('collaborat')) {
      primaryUseCase = 'Team Collaboration';
    }
    
    const leadNamePosition = `${review.firstName} ${review.lastName}`.trim() + 
      (review.jobTitle ? `, ${review.jobTitle}` : '');
    
    const seniority = classifySeniority(review.jobTitle);
    const companySizeNormalized = normalizeCompanySize(review.companySize);
    const priority = classifyPriority(bestQuote, companySizeNormalized, seniority);
    
    leads.push({
      first_name: review.firstName,
      last_name: review.lastName || null,
      lead_name_position: leadNamePosition,
      functional_role: review.jobTitle || null,
      company: review.companyName !== 'Verified User' ? review.companyName : null,
      company_size: companySizeNormalized,
      seniority,
      priority,
      email: null,
      review_link: review.link || null,
      verbatim_quote: bestQuote.substring(0, 10000),
      potential_story_angle: `${storyAngle} - ${review.industry}`,
      source: 'trustradius',
      source_detail: 'TrustRadius Review Export',
      primary_use_case: primaryUseCase,
      primary_marketing_tag: null,
    });
  }
  
  console.log(`Parsed ${reviewMap.size} unique reviews, ${leads.length} eligible leads`);
  return leads;
}

// Parse Miro Review Export format (one row per review, multiple questions in columns)
export function parseMiroExport(lines: string[], headers: string[]): ParsedLead[] {
  const getIndex = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.toLowerCase().includes(name.toLowerCase()));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const userNameIdx = getIndex(['user_name', 'user name']);
  const roleIdx = getIndex(['job_title', 'job title', 'primary_role', 'what_is_your_primary_role', 'primary role', 'role', 'title', 'position']);
  const companyIdx = getIndex(['reviewer_company', 'reviewer company']);
  const industryIdx = getIndex(['industry']);
  const companySizeIdx = getIndex(['company_size', 'company size']);
  const emailIdx = getIndex(['user_email', 'user email']);
  const reviewLinkIdx = getIndex(['review_link', 'review link']);
  const whatDoYouLikeBestIdx = getIndex(['what_do_you_like_best', 'what do you like best']);
  const businessProblemsIdx = getIndex(['business_problems', 'business problems']);
  const reviewTitleIdx = getIndex(['title_for_your_review', 'title for your review']);
  const isPublicIdx = getIndex(['is_public', 'is public']);

  const leads: ParsedLead[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    
    const values = parseCSVLine(line);
    
    // Skip non-public reviews
    if (isPublicIdx !== -1) {
      const isPublic = values[isPublicIdx] || '';
      if (isPublic.toLowerCase() !== 'yes') {
        continue;
      }
    }
    
    const userName = values[userNameIdx] || '';
    const role = values[roleIdx] || '';
    const company = values[companyIdx] || '';
    const industry = values[industryIdx] || '';
    const companySize = values[companySizeIdx] || '';
    const email = values[emailIdx] || '';
    const reviewLink = values[reviewLinkIdx] || '';
    const whatDoYouLikeBest = values[whatDoYouLikeBestIdx] || '';
    const businessProblems = values[businessProblemsIdx] || '';
    const reviewTitle = values[reviewTitleIdx] || '';
    
    // Skip rows without essential data
    if (!userName && !email) continue;
    
    const quote = whatDoYouLikeBest || businessProblems;
    if (!quote || quote.length < 30) continue;

    const nameParts = userName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || null;
    
    const leadNamePosition = userName.trim() + (role ? `, ${role}` : '');
    const storyAngle = businessProblems || reviewTitle || `${industry} professional`;
    
    const seniority = classifySeniority(role);
    const companySizeNormalized = normalizeCompanySize(companySize);
    const priority = classifyPriority(quote, companySizeNormalized, seniority);

    leads.push({
      first_name: firstName,
      last_name: lastName,
      lead_name_position: leadNamePosition,
      functional_role: role || null,
      company: company || null,
      company_size: companySizeNormalized,
      seniority,
      priority,
      email: email || null,
      review_link: reviewLink || null,
      verbatim_quote: quote.substring(0, 10000),
      potential_story_angle: storyAngle.substring(0, 1000),
      source: 'trustradius',
      source_detail: 'Miro Review Export CSV',
      primary_use_case: null,
      primary_marketing_tag: null,
    });
  }

  console.log(`Parsed ${leads.length} eligible leads from Miro Export`);
  return leads;
}

// Parse G2 Review Export format
export function parseG2Export(lines: string[], headers: string[]): ParsedLead[] {
  const getIndex = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.toLowerCase().includes(name.toLowerCase()));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const userNameIdx = getIndex(['user_name', 'user name']);
  const roleIdx = getIndex(['what_is_your_primary_role', 'what is your primary role', 'primary role']);
  const companyIdx = getIndex(['reviewer_company', 'reviewer company']);
  const industryIdx = getIndex(['industry']);
  const companySizeIdx = getIndex(['company_size', 'company size']);
  const emailIdx = getIndex(['user_email', 'user email']);
  const reviewLinkIdx = getIndex(['review_link', 'review link']);
  const whatDoYouLikeBestIdx = getIndex(['what_do_you_like_best', 'what do you like best']);
  const businessProblemsIdx = getIndex(['business_problems', 'business problems solved']);
  const isPublicIdx = getIndex(['is_public', 'is public']);
  const likelyToRecommendIdx = getIndex(['likely_to_recommend', 'likely to recommend']);
  const starRatingIdx = getIndex(['star_rating', 'star rating']);
  const anonymousFlagIdx = getIndex(['anonymous_flag', 'anonymous flag']);
  const countryIdx = getIndex(['country']);
  const reviewTitleIdx = getIndex(['title_for_your_review', 'title for your review']);
  const categoryListIdx = getIndex(['category_list', 'category list']);

  const leads: ParsedLead[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    const values = parseCSVLine(line);

    // Skip non-public reviews
    if (isPublicIdx !== -1) {
      const isPublic = values[isPublicIdx] || '';
      if (isPublic.toLowerCase() !== 'yes') continue;
    }

    // Skip anonymous reviews
    if (anonymousFlagIdx !== -1) {
      const anonFlag = values[anonymousFlagIdx] || '';
      if (anonFlag.toLowerCase() === 'anonymous') continue;
    }

    // Filter by Likely to Recommend >= 7
    const likelyToRecommend = parseInt(values[likelyToRecommendIdx] || '0');
    if (likelyToRecommend < 7) continue;

    const userName = values[userNameIdx] || '';
    const role = values[roleIdx] || '';
    const company = values[companyIdx] || '';
    const industry = values[industryIdx] || '';
    const companySize = values[companySizeIdx] || '';
    const email = values[emailIdx] || '';
    const reviewLink = values[reviewLinkIdx] || '';
    const whatDoYouLikeBest = values[whatDoYouLikeBestIdx] || '';
    const businessProblems = values[businessProblemsIdx] || '';
    const reviewTitle = values[reviewTitleIdx] || '';

    if (!userName && !email) continue;

    const quote = whatDoYouLikeBest || businessProblems;
    if (!quote || quote.length < 50) continue;
    
    // Skip generic/thin quotes that don't show transformation or use-case value
    const quoteLC = quote.toLowerCase();
    const isGenericQuote = (
      !quoteLC.includes(' ') || // single word
      /^(good|great|nice|love it|excellent|amazing|awesome|best)\b/i.test(quoteLC.trim()) && quote.length < 80
    );
    if (isGenericQuote) continue;

    const nameParts = userName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || null;

    const leadNamePosition = userName.trim() + (role ? `, ${role}` : '');
    const storyAngle = businessProblems || reviewTitle || `${industry} professional`;

    const seniority = classifySeniority(role);
    const companySizeNormalized = normalizeCompanySize(companySize);
    const priority = classifyPriority(quote, companySizeNormalized, seniority);

    // Detect use case from quote text
    let primaryUseCase: string | null = null;
    const quoteText = quote.toLowerCase();
    if (quoteText.includes('brainstorm') || quoteText.includes('ideation') || quoteText.includes('ideating')) {
      primaryUseCase = 'Brainstorming & Ideation';
    } else if (quoteText.includes('workshop') || quoteText.includes('facilitation')) {
      primaryUseCase = 'Workshops & Facilitation';
    } else if (quoteText.includes('project') || quoteText.includes('planning') || quoteText.includes('roadmap')) {
      primaryUseCase = 'Project Planning';
    } else if (quoteText.includes('diagram') || quoteText.includes('flowchart') || quoteText.includes('architecture')) {
      primaryUseCase = 'Diagramming';
    } else if (quoteText.includes('collaborat')) {
      primaryUseCase = 'Team Collaboration';
    } else if (quoteText.includes('prototype') || quoteText.includes('mockup') || quoteText.includes('wireframe')) {
      primaryUseCase = 'Prototyping';
    }

    leads.push({
      first_name: firstName,
      last_name: lastName,
      lead_name_position: leadNamePosition,
      functional_role: role || null,
      company: company || null,
      company_size: companySizeNormalized,
      seniority,
      priority,
      email: email || null,
      review_link: reviewLink || null,
      verbatim_quote: quote.substring(0, 10000),
      potential_story_angle: storyAngle.substring(0, 1000),
      source: 'g2',
      source_detail: 'G2 Review Export CSV',
      primary_use_case: primaryUseCase,
      primary_marketing_tag: null,
    });
  }

  console.log(`Parsed ${leads.length} eligible leads from G2 Export`);
  return leads;
}

// Parse simple TrustRadius format (original format)
export function parseTrustRadiusSimple(lines: string[], headers: string[]): ParsedLead[] {
  const getIndex = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.includes(name));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const userNameIdx = getIndex(['user_name']);
  const roleIdx = getIndex(['job_title', 'job title', 'primary_role', 'what_is_your_primary_role', 'primary role', 'role', 'title', 'position']);
  const companyIdx = getIndex(['reviewer_company']);
  const industryIdx = getIndex(['industry']);
  const companySizeIdx = getIndex(['company_size']);
  const emailIdx = getIndex(['user_email']);
  const reviewLinkIdx = getIndex(['review_link']);
  const whatDoYouLikeBestIdx = getIndex(['what_do_you_like_best']);
  const businessProblemsIdx = getIndex(['business_problems']);
  const reviewTitleIdx = getIndex(['title_for_your_review']);
  const isPublicIdx = getIndex(['is_public']);

  const leads: ParsedLead[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    
    if (isPublicIdx !== -1) {
      const isPublic = values[isPublicIdx] || '';
      if (isPublic.toLowerCase() !== 'yes') {
        continue;
      }
    }
    
    const userName = values[userNameIdx] || '';
    const role = values[roleIdx] || '';
    const company = values[companyIdx] || '';
    const industry = values[industryIdx] || '';
    const companySize = values[companySizeIdx] || '';
    const email = values[emailIdx] || '';
    const reviewLink = values[reviewLinkIdx] || '';
    const whatDoYouLikeBest = values[whatDoYouLikeBestIdx] || '';
    const businessProblems = values[businessProblemsIdx] || '';
    const reviewTitle = values[reviewTitleIdx] || '';
    
    if (!userName && !email) continue;
    
    const quote = whatDoYouLikeBest || businessProblems;
    if (!quote) continue;

    const nameParts = userName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || null;
    
    const leadNamePosition = userName.trim() + (role ? `, ${role}` : '');
    const storyAngle = businessProblems || reviewTitle || `${industry} professional`;
    
    const seniority = classifySeniority(role);
    const companySizeNormalized = normalizeCompanySize(companySize);
    const priority = classifyPriority(quote, companySizeNormalized, seniority);

    leads.push({
      first_name: firstName,
      last_name: lastName,
      lead_name_position: leadNamePosition,
      functional_role: role || null,
      company: company || null,
      company_size: companySizeNormalized,
      seniority,
      priority,
      email: email || null,
      review_link: reviewLink || null,
      verbatim_quote: quote.substring(0, 10000),
      potential_story_angle: storyAngle.substring(0, 1000),
      source: 'trustradius',
      source_detail: 'TrustRadius CSV',
      primary_use_case: null,
      primary_marketing_tag: null,
    });
  }

  return leads;
}
