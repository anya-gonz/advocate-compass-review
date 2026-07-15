import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

interface Lead {
  id: string
  lead_name_position: string | null
  functional_role: string | null
  company_size: string | null
  review_link: string | null
  verbatim_quote: string
}

interface EnrichmentResult {
  id: string
  jobTitle: string | null
  companySize: string | null
  employeeCount: number | null
  additionalQuotes: string[]
  updated: boolean
  error?: string
}

// Map employee count to company size tier
function mapEmployeeCountToSize(count: number): string {
  if (count >= 1001) return 'Enterprise'
  if (count >= 201) return 'Mid-market'
  return 'Small-business'
}

// Parse employee count from various formats like "11-50", "1,001-5,000", "10000+"
function parseEmployeeCount(text: string): number | null {
  const cleaned = text.replace(/,/g, '').toLowerCase()
  
  const rangeMatch = cleaned.match(/(\d+)\s*[-–]\s*(\d+)/)
  if (rangeMatch) {
    const low = parseInt(rangeMatch[1], 10)
    const high = parseInt(rangeMatch[2], 10)
    return Math.floor((low + high) / 2)
  }
  
  const plusMatch = cleaned.match(/(\d+)\+/)
  if (plusMatch) {
    return parseInt(plusMatch[1], 10)
  }
  
  const singleMatch = cleaned.match(/(\d+)\s*employees?/)
  if (singleMatch) {
    return parseInt(singleMatch[1], 10)
  }
  
  return null
}

// Extract job title from page content
function extractJobTitle(html: string): string | null {
  const patterns = [
    /<span[^>]*class="[^"]*job-title[^"]*"[^>]*>([^<]+)</i,
    /<div[^>]*class="[^"]*reviewer-title[^"]*"[^>]*>([^<]+)</i,
    /(?:title|position|role)[":\s]+([A-Z][^<"]{3,50})/i,
    /<meta[^>]*name="author"[^>]*content="([^"]+)"/i,
  ]
  
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (match && match[1]) {
      const title = match[1].trim()
      if (title.length > 3 && title.length < 100 && !title.includes('<')) {
        return title
      }
    }
  }
  
  return null
}

// Extract company size/employee count from page content
function extractCompanySize(html: string): { size: string | null; count: number | null } {
  const patterns = [
    /company\s*size[:\s]*([^<\n]{1,50})/i,
    /employees?[:\s]*([0-9,]+\s*[-–]\s*[0-9,]+)/i,
    /employees?[:\s]*([0-9,]+\+?)/i,
    /(\d{1,3}(?:,\d{3})*\s*[-–]\s*\d{1,3}(?:,\d{3})*)\s*employees/i,
    /<span[^>]*class="[^"]*company-size[^"]*"[^>]*>([^<]+)</i,
  ]
  
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (match && match[1]) {
      const count = parseEmployeeCount(match[1])
      if (count !== null) {
        return {
          size: mapEmployeeCountToSize(count),
          count
        }
      }
    }
  }
  
  const sizePatterns = [
    /\b(enterprise)\b/i,
    /\b(mid-?market)\b/i,
    /\b(small[\s-]?business|smb)\b/i,
  ]
  
  for (const pattern of sizePatterns) {
    if (pattern.test(html)) {
      const match = html.match(pattern)
      if (match) {
        const label = match[1].toLowerCase()
        if (label.includes('enterprise')) return { size: 'Enterprise', count: null }
        if (label.includes('mid')) return { size: 'Mid-market', count: null }
        if (label.includes('small') || label === 'smb') return { size: 'Small-business', count: null }
      }
    }
  }
  
  return { size: null, count: null }
}

// Extract review content/quotes from the page
function extractReviewContent(html: string): string[] {
  const sentences: string[] = []
  
  // Common review content patterns
  const contentPatterns = [
    // TrustRadius review body
    /<div[^>]*class="[^"]*review-body[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    /<div[^>]*class="[^"]*review-text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    /<div[^>]*class="[^"]*review-content[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    // G2 patterns
    /<div[^>]*class="[^"]*formatted-text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    // Generic quote/testimonial patterns
    /<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi,
    /<p[^>]*class="[^"]*quote[^"]*"[^>]*>([\s\S]*?)<\/p>/gi,
    // Pros/cons sections often have good content
    /<div[^>]*class="[^"]*pros[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    /<div[^>]*class="[^"]*likes[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
  ]
  
  for (const pattern of contentPatterns) {
    let match
    while ((match = pattern.exec(html)) !== null) {
      if (match[1]) {
        // Strip HTML tags and clean up
        const text = match[1]
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/\s+/g, ' ')
          .trim()
        
        if (text.length > 20) {
          // Split into sentences
          const sentenceMatches = text.match(/[^.!?]+[.!?]+/g)
          if (sentenceMatches) {
            for (const sentence of sentenceMatches) {
              const cleaned = sentence.trim()
              // Only include substantive sentences (not too short, not headers)
              if (cleaned.length > 30 && cleaned.length < 500) {
                sentences.push(cleaned)
              }
            }
          }
        }
      }
    }
  }
  
  // Deduplicate and return unique sentences
  return [...new Set(sentences)]
}

// Find sentences that aren't already in the existing quote
function findNewRelevantSentences(existingQuote: string, extractedSentences: string[], maxNew: number = 3): string[] {
  const existingLower = existingQuote.toLowerCase()
  const newSentences: string[] = []
  
  for (const sentence of extractedSentences) {
    const sentenceLower = sentence.toLowerCase()
    
    // Skip if this sentence (or most of it) is already in the existing quote
    const words = sentenceLower.split(/\s+/).filter(w => w.length > 3)
    const matchingWords = words.filter(word => existingLower.includes(word))
    const overlapRatio = words.length > 0 ? matchingWords.length / words.length : 1
    
    // If less than 50% overlap, it's likely a new sentence
    if (overlapRatio < 0.5) {
      // Prioritize sentences with value indicators
      const hasValueIndicators = /\b(help|save|reduce|improve|increase|better|easier|faster|efficient|love|great|excellent|amazing|transform|streamline)\b/i.test(sentence)
      
      if (hasValueIndicators) {
        newSentences.unshift(sentence) // Add to front
      } else {
        newSentences.push(sentence)
      }
    }
    
    if (newSentences.length >= maxNew * 2) break // Get extras for filtering
  }
  
  return newSentences.slice(0, maxNew)
}

// Allowed review platform domains
const ALLOWED_REVIEW_DOMAINS = [
  'trustradius.com',
  'g2.com',
  'capterra.com',
  'gartner.com',
  'softwareadvice.com',
  'peerspot.com',
]

// Blocked IP ranges (private, loopback, metadata)
function isBlockedIP(hostname: string): boolean {
  const blocked = [
    /^127\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./,
    /^0\./, /^169\.254\./, /^::1$/, /^fc00:/i, /^fe80:/i, /^localhost$/i,
  ]
  return blocked.some(r => r.test(hostname))
}

function isValidReviewUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const hostname = parsed.hostname.toLowerCase()

    if (parsed.protocol !== 'https:') return false

    if (isBlockedIP(hostname)) return false

    const isAllowed = ALLOWED_REVIEW_DOMAINS.some(domain =>
      hostname === domain || hostname.endsWith('.' + domain)
    )
    if (!isAllowed) return false

    return true
  } catch {
    return false
  }
}

// Scrape a single review page
async function scrapeReviewPage(url: string, existingQuote: string): Promise<{ 
  jobTitle: string | null
  companySize: string | null
  employeeCount: number | null
  additionalQuotes: string[]
}> {
  // Validate URL against allowed domains
  if (!isValidReviewUrl(url)) {
    console.error(`Blocked disallowed URL: ${url}`)
    return { jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [] }
  }

  try {
    console.log(`Scraping validated URL: ${url}`)
    
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 10000)

    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    })
    clearTimeout(timeoutId)

    // Block redirects to prevent SSRF via redirect
    if (response.status >= 300 && response.status < 400) {
      console.log(`Blocked redirect from ${url}`)
      return { jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [] }
    }
    
    if (!response.ok) {
      console.log(`Failed to fetch ${url}: ${response.status}`)
      return { jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [] }
    }

    // Validate Content-Type is HTML
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      console.log(`Non-HTML content-type from ${url}: ${contentType}`)
      return { jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [] }
    }
    
    const html = await response.text()
    
    const jobTitle = extractJobTitle(html)
    const { size: companySize, count: employeeCount } = extractCompanySize(html)
    
    // Extract additional review content
    const extractedSentences = extractReviewContent(html)
    const additionalQuotes = findNewRelevantSentences(existingQuote, extractedSentences, 3)
    
    console.log(`Extracted - Title: ${jobTitle}, Size: ${companySize}, Count: ${employeeCount}, New quotes: ${additionalQuotes.length}`)
    
    return { jobTitle, companySize, employeeCount, additionalQuotes }
  } catch (error) {
    console.error(`Error scraping ${url}:`, error)
    return { jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [] }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Authenticate the user
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const token = authHeader.replace('Bearer ', '')
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token)
    if (claimsError || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const userId = claimsData.claims.sub

    // Check admin role
    const { data: roleData } = await userClient
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single()

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ success: false, error: 'Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Use service role for data operations
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    let leadIds: string[] | null = null
    try {
      const body = await req.json()
      leadIds = body.leadIds || null
    } catch {
      // No body provided, process all leads
    }

    // Validate leadIds format
    if (leadIds && (!Array.isArray(leadIds) || leadIds.some(id => typeof id !== 'string' || !id.match(/^[0-9a-f-]{36}$/)))) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid leadIds format' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let query = supabase
      .from('leads')
      .select('id, lead_name_position, functional_role, company_size, review_link, verbatim_quote')
      .not('review_link', 'is', null)

    if (leadIds && leadIds.length > 0) {
      query = query.in('id', leadIds)
    }

    const { data: leads, error: fetchError } = await query

    if (fetchError) {
      console.error('Error fetching leads:', fetchError)
      return new Response(
        JSON.stringify({ success: false, error: 'Failed to fetch leads for enrichment.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!leads || leads.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'No leads with review links found', results: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log(`Processing ${leads.length} leads with review links`)

    const results: EnrichmentResult[] = []

    for (const lead of leads) {
      if (!lead.review_link) {
        results.push({ id: lead.id, jobTitle: null, companySize: null, employeeCount: null, additionalQuotes: [], updated: false })
        continue
      }

      const { jobTitle, companySize, employeeCount, additionalQuotes } = await scrapeReviewPage(
        lead.review_link, 
        lead.verbatim_quote || ''
      )

      const updates: Record<string, string | null> = {}
      let shouldUpdate = false

      // Update job title if found and different from current
      if (jobTitle) {
        const currentName = lead.lead_name_position?.split(',')[0]?.trim() || ''
        const newPosition = `${currentName}, ${jobTitle}`
        if (lead.lead_name_position !== newPosition) {
          updates.lead_name_position = newPosition
          updates.functional_role = jobTitle
          shouldUpdate = true
        }
      }

      // Update company size if found and different from current
      if (companySize && lead.company_size !== companySize) {
        updates.company_size = companySize
        shouldUpdate = true
      }

      // Append additional quotes to verbatim_quote if found
      if (additionalQuotes.length > 0) {
        const newQuote = lead.verbatim_quote + ' ' + additionalQuotes.join(' ')
        updates.verbatim_quote = newQuote
        shouldUpdate = true
      }

      if (shouldUpdate) {
        const { error: updateError } = await supabase
          .from('leads')
          .update(updates)
          .eq('id', lead.id)

        if (updateError) {
          console.error(`Error updating lead ${lead.id}:`, updateError)
          results.push({
            id: lead.id,
            jobTitle,
            companySize,
            employeeCount,
            additionalQuotes,
            updated: false,
            error: updateError.message
          })
        } else {
          console.log(`Updated lead ${lead.id}:`, updates)
          results.push({
            id: lead.id,
            jobTitle,
            companySize,
            employeeCount,
            additionalQuotes,
            updated: true
          })
        }
      } else {
        results.push({
          id: lead.id,
          jobTitle,
          companySize,
          employeeCount,
          additionalQuotes,
          updated: false
        })
      }

      // Add small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500))
    }

    const updatedCount = results.filter(r => r.updated).length
    console.log(`Enrichment complete. Updated ${updatedCount}/${leads.length} leads`)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processed ${leads.length} leads, updated ${updatedCount}`,
        results
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('Error in enrich-leads:', error)
    return new Response(
      JSON.stringify({ success: false, error: 'Enrichment failed. Please try again or contact support.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
