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

function classifyPriority(quote: string, seniority: string): string {
  const text = quote.toLowerCase()
  const strongPatterns = [/\d+\s*%/, /\d+x\b/i, /\d+\s*(hours?|days?|weeks?|minutes?|months?)/i, /\b(half|twice|triple|double)\b/i, /from\s+\d+.*to\s+\d+/i, /\$\d+/, /\broi\b/i, /reduced?\s+(by\s+)?\d+/i, /saved?\s+\d+/i]
  const mediumPatterns = [/\bused to\b.*\bnow\b/i, /\btransform/i, /\bstreamline/i, /\bgame.?changer\b/i, /\befficienc/i, /\bproductiv/i, /\bcollaborat/i]
  const hasStrong = strongPatterns.some(p => p.test(text))
  const hasMedium = mediumPatterns.some(p => p.test(text))
  let score = 0
  if (hasStrong) score += 3
  if (hasMedium) score += 1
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
      .download('g2-api-export.csv')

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
    console.log(`CSV: ${lines.length} lines, headers: ${headers.join(', ')}`)

    const getIdx = (names: string[]): number => {
      for (const name of names) {
        const n = name.toLowerCase().replace(/\s+/g, '_')
        const idx = headers.findIndex(h => h === n || h.includes(n))
        if (idx !== -1) return idx
      }
      return -1
    }

    // Map columns for this G2 API export format
    const starRatingIdx = getIdx(['star_rating'])
    const titleIdx = getIdx(['title'])
    const loveBestIdx = getIdx(['comment_answer_love'])
    const hateIdx = getIdx(['comment_answer_hate'])
    const benefitsIdx = getIdx(['comment_answer_benefits'])
    const userNameIdx = getIdx(['user_name'])
    const isPublicIdx = getIdx(['is_public'])
    const slugIdx = getIdx(['slug'])
    const submittedAtIdx = getIdx(['submitted_at'])
    const verifiedIdx = getIdx(['verified_current_user'])

    console.log(`Indices - star:${starRatingIdx} love:${loveBestIdx} benefits:${benefitsIdx} name:${userNameIdx} public:${isPublicIdx} slug:${slugIdx}`)

    // Load ALL existing review links for dedup (paginate past 1000-row limit)
    const existingLinks = new Set<string>()
    const existingNames = new Set<string>()
    let offset = 0
    const PAGE_SIZE = 1000
    while (true) {
      const { data: page } = await supabase
        .from('leads')
        .select('review_link, first_name, last_name')
        .range(offset, offset + PAGE_SIZE - 1)
      if (!page || page.length === 0) break
      for (const l of page) {
        if (l.review_link) existingLinks.add(l.review_link)
        if (l.first_name && l.last_name) {
          existingNames.add(`${l.first_name.toLowerCase()} ${l.last_name.toLowerCase()}`)
        }
      }
      if (page.length < PAGE_SIZE) break
      offset += PAGE_SIZE
    }
    console.log(`Loaded ${existingLinks.size} existing links, ${existingNames.size} existing names for dedup`)

    let inserted = 0
    let skipped = 0
    let filtered = 0
    let errors = 0
    const batch: any[] = []

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i])

      // Filter by star rating >= 3.5 (equivalent to 7/10)
      const starRating = parseFloat(values[starRatingIdx] || '0')
      if (starRating < 3.5) { filtered++; continue }

      // Filter non-public reviews
      const isPublic = (values[isPublicIdx] || '0').trim()
      if (isPublic !== '1') { filtered++; continue }

      const userName = (values[userNameIdx] || '').trim()

      // Skip anonymous / "Verified User" reviews
      if (!userName || userName.toLowerCase().startsWith('verified user')) { filtered++; continue }

      const slug = (values[slugIdx] || '').trim()
      const reviewLink = slug ? `https://www.g2.com/products/miro/reviews/${slug}` : null

      // Dedup by review link
      if (reviewLink && existingLinks.has(reviewLink)) { skipped++; continue }

      // Dedup by name
      const nameLower = userName.toLowerCase()
      if (existingNames.has(nameLower)) { skipped++; continue }

      const loveBest = (values[loveBestIdx] || '').trim()
      const benefits = (values[benefitsIdx] || '').trim()
      const reviewTitle = (values[titleIdx] || '').trim()

      // Need a meaningful quote
      const quote = loveBest || benefits
      if (!quote || quote.length < 50) { filtered++; continue }

      // Skip generic short quotes
      const quoteLC = quote.toLowerCase().trim()
      if (/^(good|great|nice|love it|excellent|amazing|awesome|best)\b/i.test(quoteLC) && quote.length < 80) { filtered++; continue }

      const nameParts = userName.split(' ')
      const firstName = nameParts[0] || ''
      const lastName = nameParts.slice(1).join(' ') || null
      const leadNamePosition = userName
      const storyAngle = benefits || reviewTitle || 'G2 Reviewer'
      const seniority = 'Not specified' // No role info in this export
      const priority = classifyPriority(quote, seniority)
      const primaryUseCase = detectUseCase(quote)

      batch.push({
        first_name: firstName,
        last_name: lastName,
        lead_name_position: leadNamePosition,
        functional_role: null,
        company: null,
        company_size: null,
        seniority,
        priority,
        email: null,
        review_link: reviewLink,
        verbatim_quote: quote.substring(0, 10000),
        potential_story_angle: storyAngle.substring(0, 1000),
        source: 'g2',
        source_detail: 'G2 API Export CSV',
        primary_use_case: primaryUseCase,
        primary_marketing_tag: null,
        is_anonymous: false,
        review_is_private: false,
      })

      // Track to avoid dupes within this file
      if (reviewLink) existingLinks.add(reviewLink)
      existingNames.add(nameLower)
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
