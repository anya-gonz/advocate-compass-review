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

function classifyFunctionalRole(title: string, department: string): string | null {
  const text = `${title} ${department}`.toLowerCase()
  if (/\b(engineer|developer|software|devops|sre|architect|backend|frontend|full.?stack)\b/.test(text)) return 'Engineering'
  if (/\b(product\s*manag|product\s*own)\b/.test(text)) return 'Product Management'
  if (/\b(design|ux|ui|creative|industrial\s*design)\b/.test(text)) return 'Design'
  if (/\b(market|brand|content|seo|growth)\b/.test(text)) return 'Marketing'
  if (/\b(sales|account\s*exec|business\s*develop)\b/.test(text)) return 'Sales'
  if (/\b(project\s*manag|program\s*manag|pmo|scrum|agile)\b/.test(text)) return 'Project Management'
  if (/\b(data|analytics|business\s*intellig)\b/.test(text)) return 'Data & Analytics'
  if (/\b(hr|human\s*resource|people|talent)\b/.test(text)) return 'HR & People'
  if (/\b(it\b|information\s*tech|systems)\b/.test(text)) return 'IT'
  if (/\b(consult|advisory)\b/.test(text)) return 'Consulting'
  if (/\b(operat|process)\b/.test(text)) return 'Operations'
  if (/\b(innovat|research|r&d)\b/.test(text)) return 'Innovation & R&D'
  if (/\b(corporate|event)\b/.test(text)) return 'Operations'
  return null
}

function normalizeCompanySize(sizeStr: string): string {
  if (!sizeStr) return 'Small-business'
  const s = sizeStr.toLowerCase().replace(/,/g, '')
  const m = s.match(/(\d+)/)
  if (m) {
    const num = parseInt(m[1], 10)
    if (num >= 10001) return 'Enterprise'
    if (num >= 1001) return 'Enterprise'
    if (num >= 200) return 'Mid-market'
    return 'Small-business'
  }
  return 'Small-business'
}

function classifyPriority(quote: string, seniority: string): string {
  const text = quote.toLowerCase()
  const strongPatterns = [/\d+\s*%/, /\d+x\b/i, /\d+\s*(hours?|days?|weeks?|minutes?|months?)/i, /\b(half|twice|triple|double)\b/i, /\broi\b/i, /reduced?\s+(by\s+)?\d+/i, /saved?\s+\d+/i]
  const mediumPatterns = [/\bused to\b.*\bnow\b/i, /\btransform/i, /\bstreamline/i, /\bgame.?changer\b/i, /\befficienc/i, /\bproductiv/i, /\bcollaborat/i, /\breplac/i]
  const hasStrong = strongPatterns.some(p => p.test(text))
  const hasMedium = mediumPatterns.some(p => p.test(text))
  let score = 0
  if (hasStrong) score += 3
  if (hasMedium) score += 1
  if (seniority === 'Senior' || seniority === 'Senior/Decision-Adjacent') score += 1
  if (quote.length > 500) score += 1
  if (score >= 4) return 'Strong'
  if (score >= 2) return 'Medium'
  return 'Weak'
}

function detectUseCase(quote: string): string | null {
  const q = quote.toLowerCase()
  if (q.includes('brainstorm') || q.includes('ideation') || q.includes('ideating')) return 'Brainstorming & Ideation'
  if (q.includes('workshop') || q.includes('facilitation')) return 'Workshops & Facilitation'
  if (q.includes('project') || q.includes('planning') || q.includes('roadmap')) return 'Project Planning'
  if (q.includes('diagram') || q.includes('flowchart') || q.includes('architecture') || q.includes('workflow')) return 'Diagramming'
  if (q.includes('collaborat')) return 'Team Collaboration'
  if (q.includes('prototype') || q.includes('mockup') || q.includes('wireframe')) return 'Prototyping'
  if (q.includes('user journey') || q.includes('customer journey')) return 'Journey Mapping'
  if (q.includes('retrospective') || q.includes('retro')) return 'Agile & Retrospectives'
  return null
}

interface ReviewGroup {
  reviewId: string
  rating: number
  link: string
  firstName: string
  lastName: string
  industry: string
  department: string
  jobType: string
  jobTitle: string
  companyName: string
  companySize: string
  wordCount: number
  responses: { questionTitle: string; question: string; response: string; followupQ: string; followupR: string }[]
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

    const { data: fileData, error: downloadErr } = await supabase.storage
      .from('csv-uploads')
      .download('trustradius-reviews.csv')

    if (downloadErr || !fileData) {
      console.error('Download error:', downloadErr)
      return new Response(JSON.stringify({ error: 'Failed to download CSV from storage' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const csvText = await fileData.text()

    // Split into lines handling multi-line quoted fields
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

    const reviewIdIdx = getIdx(['review_id'])
    const ratingIdx = getIdx(['rating'])
    const linkIdx = getIdx(['link'])
    const firstNameIdx = getIdx(['first_name'])
    const lastNameIdx = getIdx(['last_name'])
    const industryIdx = getIdx(['industry'])
    const departmentIdx = getIdx(['department'])
    const jobTypeIdx = getIdx(['job_type'])
    const jobTitleIdx = getIdx(['job_title'])
    const companyNameIdx = getIdx(['company_name'])
    const companySizeIdx = getIdx(['company_size'])
    const wordCountIdx = getIdx(['word_count'])
    const questionTitleIdx = getIdx(['question_title'])
    const questionIdx = getIdx(['question'])
    const responseIdx = getIdx(['response'])
    const followupQIdx = getIdx(['followup_question'])
    const followupRIdx = getIdx(['followup_response'])

    console.log(`Key indices - reviewId:${reviewIdIdx} rating:${ratingIdx} link:${linkIdx} firstName:${firstNameIdx} company:${companyNameIdx}`)

    // Group rows by Review ID
    const groups = new Map<string, ReviewGroup>()

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i])
      const reviewId = (values[reviewIdIdx] || '').trim()
      if (!reviewId) continue

      if (!groups.has(reviewId)) {
        groups.set(reviewId, {
          reviewId,
          rating: parseInt(values[ratingIdx] || '0', 10),
          link: (values[linkIdx] || '').trim(),
          firstName: (values[firstNameIdx] || '').trim(),
          lastName: (values[lastNameIdx] || '').trim(),
          industry: (values[industryIdx] || '').trim(),
          department: (values[departmentIdx] || '').trim(),
          jobType: (values[jobTypeIdx] || '').trim(),
          jobTitle: (values[jobTitleIdx] || '').trim(),
          companyName: (values[companyNameIdx] || '').trim(),
          companySize: (values[companySizeIdx] || '').trim(),
          wordCount: parseInt(values[wordCountIdx] || '0', 10),
          responses: [],
        })
      }

      const response = (values[responseIdx] || '').trim()
      const followupR = (values[followupRIdx] || '').trim()
      if (response || followupR) {
        groups.get(reviewId)!.responses.push({
          questionTitle: (values[questionTitleIdx] || '').trim(),
          question: (values[questionIdx] || '').trim(),
          response,
          followupQ: (values[followupQIdx] || '').trim(),
          followupR,
        })
      }
    }

    console.log(`Grouped into ${groups.size} unique reviewers`)

    // Load existing links for dedup
    const existingLinks = new Set<string>()
    let offset = 0
    const PAGE_SIZE = 1000
    while (true) {
      const { data: page } = await supabase
        .from('leads')
        .select('review_link')
        .range(offset, offset + PAGE_SIZE - 1)
      if (!page || page.length === 0) break
      for (const l of page) {
        if (l.review_link) existingLinks.add(l.review_link)
      }
      if (page.length < PAGE_SIZE) break
      offset += PAGE_SIZE
    }
    console.log(`Loaded ${existingLinks.size} existing links for dedup`)

    let inserted = 0
    let skipped = 0
    let filtered = 0
    let errors = 0
    const batch: any[] = []

    for (const [, group] of groups) {
      // Dedup by review link
      if (group.link && existingLinks.has(group.link)) { skipped++; continue }

      // Filter low ratings
      if (group.rating < 6) { filtered++; continue }

      // Check if anonymous
      const isVerifiedUser = group.firstName === 'Verified' && group.lastName === 'User'
      const isAnonymous = isVerifiedUser || !group.firstName

      // Build consolidated verbatim quote from all responses
      const quoteParts: string[] = []
      for (const r of group.responses) {
        if (!r.response) continue
        quoteParts.push(`**${r.questionTitle}**: ${r.response}`)
        if (r.followupR) {
          quoteParts.push(`  _Follow-up (${r.followupQ}):_ ${r.followupR}`)
        }
      }
      const verbatimQuote = quoteParts.join('\n\n')
      if (!verbatimQuote || verbatimQuote.length < 100) { filtered++; continue }

      // Determine company — skip "Verified User" as company name
      const company = (group.companyName && group.companyName !== 'Verified User') ? group.companyName : null
      const jobTitle = (group.jobTitle && group.jobTitle !== 'Verified User') ? group.jobTitle : group.jobType || null

      const seniority = classifySeniority(jobTitle || '')
      const functionalRole = classifyFunctionalRole(jobTitle || '', group.department)
      const companySize = normalizeCompanySize(group.companySize)
      const priority = classifyPriority(verbatimQuote, seniority)
      const primaryUseCase = detectUseCase(verbatimQuote)

      const firstName = isAnonymous ? null : group.firstName
      const lastName = isAnonymous ? null : group.lastName
      const namePosition = isAnonymous
        ? `Anonymous ${jobTitle || 'Reviewer'} – ${company || group.industry || 'Unknown'}`
        : `${group.firstName} ${group.lastName}`.trim() + (jobTitle ? ` – ${jobTitle}` : '')

      // Build story angle from best responses
      const usageResponse = group.responses.find(r => r.questionTitle === 'Product Usage')
      const roiResponse = group.responses.find(r => r.questionTitle === 'Return on Investment')
      const storyAngle = usageResponse?.response || roiResponse?.response || `${jobTitle || 'Reviewer'} at ${company || 'Unknown'} – ${group.industry}`

      const tone = group.rating >= 9 ? 'Enthusiastic' : group.rating >= 7 ? 'Positive' : 'Neutral'

      batch.push({
        first_name: firstName,
        last_name: lastName,
        lead_name_position: namePosition,
        functional_role: functionalRole,
        company,
        company_size: companySize,
        seniority,
        priority,
        email: null,
        review_link: group.link || null,
        verbatim_quote: verbatimQuote.substring(0, 10000),
        potential_story_angle: storyAngle.substring(0, 1000),
        source: 'trustradius',
        source_detail: 'TrustRadius Review Export CSV',
        primary_use_case: primaryUseCase,
        primary_marketing_tag: null,
        is_anonymous: isAnonymous,
        review_is_private: false,
        tone,
      })

      if (group.link) existingLinks.add(group.link)
    }

    console.log(`Prepared ${batch.length} leads (${skipped} dupes, ${filtered} filtered)`)

    // Insert
    for (let i = 0; i < batch.length; i += 50) {
      const chunk = batch.slice(i, i + 50)
      const { error } = await supabase.from('leads').insert(chunk)
      if (error) {
        console.error(`Insert error at ${i}:`, error.message)
        errors += chunk.length
      } else {
        inserted += chunk.length
      }
    }

    // Cleanup
    await supabase.storage.from('csv-uploads').remove(['trustradius-reviews.csv'])

    console.log(`Done: ${inserted} inserted, ${skipped} dupes, ${filtered} filtered, ${errors} errors`)

    return new Response(JSON.stringify({
      success: true,
      inserted,
      skipped,
      filtered,
      errors,
      totalReviewers: groups.size,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
