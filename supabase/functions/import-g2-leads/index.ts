import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

function parseCSVLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  result.push(current.trim())
  return result
}

function classifySeniority(title: string): string {
  if (!title) return 'Not specified'
  const t = title.toLowerCase()
  if (/\b(ceo|cto|cfo|cio|coo|chief|president|founder|owner)\b/.test(t)) return 'Senior/Decision-Adjacent'
  if (/\b(vp|vice president|director|head of|principal|partner)\b/.test(t)) return 'Senior/Decision-Adjacent'
  if (/\b(senior|sr\.?|lead|manager|architect|staff|strategist)\b/.test(t)) return 'Senior'
  if (/\b(consultant|analyst|engineer|developer|designer|specialist|coordinator|executive|administrator|advisor)\b/.test(t)) return 'Mid-level'
  if (/\b(junior|jr\.?|associate|entry|intern|trainee|assistant)\b/.test(t)) return 'Junior'
  return 'Not specified'
}

function normalizeCompanySize(size: string): string {
  if (!size) return 'Small-business'
  const s = size.toLowerCase().replace(/,/g, '')
  const countMatch = s.match(/(\d+)/)
  if (countMatch) {
    const num = parseInt(countMatch[1], 10)
    if (num >= 1001) return 'Enterprise'
    if (num >= 200) return 'Mid-market'
    return 'Small-business'
  }
  if (s.includes('enterprise') || s.includes('large')) return 'Enterprise'
  if (s.includes('mid') || s.includes('medium')) return 'Mid-market'
  return 'Small-business'
}

function classifyPriority(quote: string, companySize: string, seniority: string): string {
  const text = quote.toLowerCase()
  const strongPatterns = [/\d+\s*%/, /\d+x\b/i, /\d+\s*(hours?|days?|weeks?|minutes?|months?)/i, /\b(half|twice|triple|double)\b/i, /from\s+\d+.*to\s+\d+/i, /\$\d+/, /\broi\b/i, /reduced?\s+(by\s+)?\d+/i, /saved?\s+\d+/i]
  const mediumPatterns = [/\bused to\b.*\bnow\b/i, /\btransform/i, /\bstreamline/i, /\bgame.?changer\b/i, /\befficienc/i, /\bproductiv/i, /\bcollaborat/i]
  const hasStrong = strongPatterns.some(p => p.test(text))
  const hasMedium = mediumPatterns.some(p => p.test(text))
  let score = 0
  if (hasStrong) score += 3
  if (hasMedium) score += 1
  if (companySize === 'Enterprise') score += 2
  if (seniority === 'Senior' || seniority === 'Senior/Decision-Adjacent') score += 1
  if (quote.length > 300) score += 1
  if (score >= 4) return 'Strong'
  if (score >= 2) return 'Medium'
  return 'Weak'
}

function detectUseCase(quote: string): string | null {
  const q = quote.toLowerCase()
  if (q.includes('brainstorm') || q.includes('ideation') || q.includes('ideating')) return 'Brainstorming & Ideation'
  if (q.includes('workshop') || q.includes('facilitation')) return 'Workshops & Facilitation'
  if (q.includes('project') || q.includes('planning') || q.includes('roadmap')) return 'Project Planning'
  if (q.includes('diagram') || q.includes('flowchart') || q.includes('architecture')) return 'Diagramming'
  if (q.includes('collaborat')) return 'Team Collaboration'
  if (q.includes('prototype') || q.includes('mockup') || q.includes('wireframe')) return 'Prototyping'
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // Admin auth check
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    const { data: userData, error: userErr } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', userData.user.id).eq('role', 'admin').maybeSingle()
    if (!roleData) {
      return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // Download CSV from storage
    const { data: fileData, error: downloadErr } = await supabase.storage
      .from('csv-uploads')
      .download('g2-import.csv')

    if (downloadErr || !fileData) {
      console.error('Download error:', downloadErr)
      return new Response(JSON.stringify({ error: 'Failed to download CSV from storage' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const csvText = await fileData.text()

    // Split into lines, handling multi-line quoted fields
    const lines: string[] = []
    let current = ''
    let inQuotes = false
    for (const char of csvText) {
      if (char === '"') inQuotes = !inQuotes
      if ((char === '\n' || char === '\r') && !inQuotes) {
        if (current.trim()) lines.push(current)
        current = ''
      } else if (char !== '\r') {
        current += char
      }
    }
    if (current.trim()) lines.push(current)

    if (lines.length < 2) {
      return new Response(JSON.stringify({ error: 'CSV too short' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, '_'))
    console.log(`CSV: ${lines.length} lines, headers: ${headers.slice(0, 10).join(', ')}`)

    const getIdx = (names: string[]): number => {
      for (const name of names) {
        const n = name.toLowerCase().replace(/\s+/g, '_')
        const idx = headers.findIndex(h => h.includes(n))
        if (idx !== -1) return idx
      }
      return -1
    }

    const userNameIdx = getIdx(['user_name'])
    const roleIdx = getIdx(['what_is_your_primary_role', 'primary_role'])
    const companyIdx = getIdx(['reviewer_company'])
    const companySizeIdx = getIdx(['company_size'])
    const emailIdx = getIdx(['user_email'])
    const reviewLinkIdx = getIdx(['review_link'])
    const likeBestIdx = getIdx(['what_do_you_like_best'])
    const bizProblemsIdx = getIdx(['business_problems'])
    const isPublicIdx = getIdx(['is_public'])
    const likelyIdx = getIdx(['likely_to_recommend'])
    const anonFlagIdx = getIdx(['anonymous_flag'])
    const industryIdx = getIdx(['industry'])
    const titleIdx = getIdx(['title_for_your_review'])
    const starRatingIdx = getIdx(['star_rating'])

    console.log(`Indices - name:${userNameIdx} email:${emailIdx} link:${reviewLinkIdx} like:${likeBestIdx} biz:${bizProblemsIdx} likely:${likelyIdx}`)

    // Get all existing review links and emails to check for duplicates (paginate past 1000-row limit)
    const existingLinks = new Set<string>()
    const existingEmails = new Set<string>()
    let offset = 0
    const PAGE_SIZE = 1000
    while (true) {
      const { data: page } = await supabase
        .from('leads')
        .select('review_link, email')
        .range(offset, offset + PAGE_SIZE - 1)
      if (!page || page.length === 0) break
      for (const l of page) {
        if (l.review_link) existingLinks.add(l.review_link)
        if (l.email) existingEmails.add(l.email.toLowerCase())
      }
      if (page.length < PAGE_SIZE) break
      offset += PAGE_SIZE
    }
    console.log(`Loaded ${existingLinks.size} existing links, ${existingEmails.size} existing emails for dedup`)

    let inserted = 0
    let skipped = 0
    let filtered = 0
    let errors = 0
    const batch: any[] = []

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i])

      // Skip non-public
      if (isPublicIdx !== -1 && (values[isPublicIdx] || '').toLowerCase() !== 'yes') { filtered++; continue }
      // Skip anonymous
      if (anonFlagIdx !== -1 && (values[anonFlagIdx] || '').toLowerCase() === 'anonymous') { filtered++; continue }
      // Filter by likely to recommend >= 7
      const likely = parseInt(values[likelyIdx] || '0')
      if (likely < 7) { filtered++; continue }

      const userName = (values[userNameIdx] || '').trim()
      const role = (values[roleIdx] || '').trim()
      const company = (values[companyIdx] || '').trim()
      const companySize = (values[companySizeIdx] || '').trim()
      const email = (values[emailIdx] || '').trim()
      const reviewLink = (values[reviewLinkIdx] || '').trim()
      const likeBest = (values[likeBestIdx] || '').trim()
      const bizProblems = (values[bizProblemsIdx] || '').trim()
      const industry = (values[industryIdx] || '').trim()
      const reviewTitle = (values[titleIdx] || '').trim()

      if (!userName && !email) { filtered++; continue }

      const quote = likeBest || bizProblems
      if (!quote || quote.length < 50) { filtered++; continue }

      // Skip generic quotes
      const quoteLC = quote.toLowerCase().trim()
      if (/^(good|great|nice|love it|excellent|amazing|awesome|best)\b/i.test(quoteLC) && quote.length < 80) { filtered++; continue }

      // Check duplicates
      if (reviewLink && existingLinks.has(reviewLink)) { skipped++; continue }
      if (email && existingEmails.has(email.toLowerCase())) { skipped++; continue }

      const nameParts = userName.split(' ')
      const firstName = nameParts[0] || ''
      const lastName = nameParts.slice(1).join(' ') || null
      const leadNamePosition = userName + (role ? `, ${role}` : '')
      const storyAngle = bizProblems || reviewTitle || `${industry} professional`
      const seniority = classifySeniority(role)
      const companySizeNorm = normalizeCompanySize(companySize)
      const priority = classifyPriority(quote, companySizeNorm, seniority)
      const primaryUseCase = detectUseCase(quote)

      batch.push({
        first_name: firstName,
        last_name: lastName,
        lead_name_position: leadNamePosition,
        functional_role: role || null,
        company: company || null,
        company_size: companySizeNorm,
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
        is_anonymous: false,
        review_is_private: false,
      })

      // Track to avoid duplicates within this file
      if (reviewLink) existingLinks.add(reviewLink)
      if (email) existingEmails.add(email.toLowerCase())
    }

    console.log(`Parsed ${batch.length} new leads (${skipped} duplicates, ${filtered} filtered out)`)

    // Insert in batches of 50
    for (let i = 0; i < batch.length; i += 50) {
      const chunk = batch.slice(i, i + 50)
      const { error } = await supabase.from('leads').insert(chunk)
      if (error) {
        console.error(`Batch insert error at ${i}:`, error.message)
        errors += chunk.length
      } else {
        inserted += chunk.length
      }
    }

    console.log(`Done: ${inserted} inserted, ${skipped} duplicates, ${filtered} filtered, ${errors} errors`)

    return new Response(JSON.stringify({
      success: true,
      inserted,
      skipped,
      filtered,
      errors,
      totalRows: lines.length - 1,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
