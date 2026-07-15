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
      inQuotes = !inQuotes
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
  if (/\b(senior|sr\.?|lead|manager|architect|staff|strategist|portfolio)\b/.test(t)) return 'Senior'
  if (/\b(consultant|analyst|engineer|developer|designer|specialist|coordinator|executive|administrator|advisor|planner|researcher|scientist)\b/.test(t)) return 'Mid-level'
  if (/\b(junior|jr\.?|associate|entry|intern|trainee|assistant|graduate)\b/.test(t)) return 'Junior'
  return 'Not specified'
}

function classifyFunctionalRole(title: string, department: string): string | null {
  const text = `${title} ${department}`.toLowerCase()
  if (/\b(engineer|developer|software|devops|sre|architect|flutter|backend|frontend|full.?stack)\b/.test(text)) return 'Engineering'
  if (/\b(product\s*manag|product\s*own|product\s*strat|product\s*ops)\b/.test(text)) return 'Product Management'
  if (/\b(design|ux|ui|creative)\b/.test(text)) return 'Design'
  if (/\b(market|brand|content|seo|growth|demand\s*gen|communications)\b/.test(text)) return 'Marketing'
  if (/\b(sales|account\s*exec|business\s*develop|revenue)\b/.test(text)) return 'Sales'
  if (/\b(customer\s*success|customer\s*service|customer\s*ops|support|cx)\b/.test(text)) return 'Customer Success'
  if (/\b(project\s*manag|program\s*manag|pmo|scrum|agile)\b/.test(text)) return 'Project Management'
  if (/\b(data|analytics|business\s*intellig|bi\b)\b/.test(text)) return 'Data & Analytics'
  if (/\b(hr|human\s*resource|people|talent|recruit)\b/.test(text)) return 'HR & People'
  if (/\b(it\b|information\s*tech|systems|infrastructure|security)\b/.test(text)) return 'IT'
  if (/\b(consult|advisory)\b/.test(text)) return 'Consulting'
  if (/\b(operat|process|continuous\s*improve)\b/.test(text)) return 'Operations'
  if (/\b(innovat|research|r&d)\b/.test(text)) return 'Innovation & R&D'
  if (/\b(finance|accounting|cfo)\b/.test(text)) return 'Finance'
  return null
}

const KNOWN_ENTERPRISE_COMPANIES = new Set([
  'ikea', 'google', 'microsoft', 'amazon', 'apple', 'meta', 'netflix',
  'salesforce', 'oracle', 'sap', 'ibm', 'intel', 'cisco', 'adobe',
  'dell', 'hp', 'samsung', 'sony', 'toyota', 'volkswagen', 'siemens', 'bosch',
  'unilever', 'nestle', 'pfizer', 'roche', 'novartis', 'merck', 'bayer',
  'accenture', 'deloitte', 'mckinsey', 'kpmg', 'pwc', 'ey',
  'jpmorgan', 'goldman sachs', 'hsbc', 'barclays', 'ubs',
  'uber', 'airbnb', 'spotify', 'shopify', 'stripe', 'slack', 'zoom',
  'atlassian', 'figma', 'canva', 'notion', 'asana', 'tesla', 'spacex',
  'coca-cola', 'pepsi', 'nike', 'adidas', 'walmart', 'target', 'costco',
  'disney', 'visa', 'mastercard', 'paypal', 'linkedin',
  'miro', 'datadog', 'snowflake', 'twilio', 'okta', 'cloudflare',
  'mongodb', 'servicenow', 'workday', 'zendesk', 'hubspot',
  'british gas', 'centrica', 'ntt data', 'infosys', 'wipro', 'tcs',
  'delta air lines', 'publix', 'arco educação',
])

function isKnownEnterprise(companyName: string): boolean {
  if (!companyName) return false
  const n = companyName.toLowerCase().trim()
  if (KNOWN_ENTERPRISE_COMPANIES.has(n)) return true
  for (const known of KNOWN_ENTERPRISE_COMPANIES) {
    if (n.includes(known) || known.includes(n)) return true
  }
  return false
}

function normalizeCompanySize(sizeStr: string, companyName?: string): string {
  if (companyName && isKnownEnterprise(companyName)) return 'Enterprise'
  if (!sizeStr) return 'Small-business'
  const s = sizeStr.toLowerCase().replace(/,/g, '')
  const m = s.match(/(\d+)/)
  if (m) {
    const num = parseInt(m[1], 10)
    if (num >= 1001) return 'Enterprise'
    if (num >= 200) return 'Mid-market'
    return 'Small-business'
  }
  return 'Small-business'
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
      .download('reference-candidates.csv')

    if (downloadErr || !fileData) {
      console.error('Download error:', downloadErr)
      return new Response(JSON.stringify({ error: 'Failed to download CSV' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const csvText = await fileData.text()
    const lines = csvText.split('\n').filter((l: string) => l.trim())
    const headers = parseCSVLine(lines[0]).map((h: string) => h.toLowerCase().replace(/\s+/g, '_'))

    console.log(`CSV: ${lines.length} lines, headers: ${headers.join(', ')}`)

    const getIdx = (names: string[]): number => {
      for (const name of names) {
        const normalized = name.toLowerCase().replace(/\s+/g, '_')
        const idx = headers.findIndex((h: string) => h === normalized || h.includes(normalized))
        if (idx !== -1) return idx
      }
      return -1
    }

    const firstNameIdx = getIdx(['first_name'])
    const lastNameIdx = getIdx(['last_name'])
    const titleIdx = getIdx(['title'])
    const departmentIdx = getIdx(['department'])
    const companyIdx = getIdx(['company'])
    const companySizeIdx = getIdx(['company_size'])
    const countryIdx = getIdx(['country'])
    const linkIdx = getIdx(['link'])
    const emailIdx = getIdx(['email'])
    const publicIdx = getIdx(['public'])
    const referenceIdx = getIdx(['reference'])
    const ratingIdx = getIdx(['rating'])
    const wordCountIdx = getIdx(['word_count'])

    console.log(`Indices: firstName=${firstNameIdx} lastName=${lastNameIdx} title=${titleIdx} company=${companyIdx} link=${linkIdx} email=${emailIdx} public=${publicIdx} reference=${referenceIdx}`)

    // Fetch existing review links to skip duplicates
    const { data: existingLeads } = await supabase
      .from('leads')
      .select('id, review_link, email')

    const existingLinks = new Set((existingLeads || []).map((l: any) => l.review_link).filter(Boolean))
    const existingEmails = new Set((existingLeads || []).map((l: any) => l.email?.toLowerCase()).filter(Boolean))

    // Also update existing leads that match to mark as reference
    const linkToId = new Map<string, string>()
    const emailToId = new Map<string, string>()
    for (const l of (existingLeads || [])) {
      if (l.review_link) linkToId.set(l.review_link, l.id)
      if (l.email) emailToId.set(l.email.toLowerCase(), l.id)
    }

    let inserted = 0
    let skipped = 0
    let updatedRef = 0
    let errors = 0
    const batchSize = 50
    let batch: any[] = []
    const refUpdateIds: string[] = []

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i])
      if (values.length < 5) continue

      const firstName = (values[firstNameIdx] || '').trim()
      const lastName = (values[lastNameIdx] || '').trim()
      const title = (values[titleIdx] || '').trim()
      const department = (values[departmentIdx] || '').trim()
      const company = (values[companyIdx] || '').trim()
      const companySize = (values[companySizeIdx] || '').trim()
      const link = (values[linkIdx] || '').trim()
      const email = (values[emailIdx] || '').trim().toLowerCase()
      const isPublic = (values[publicIdx] || '').trim()
      const isReference = (values[referenceIdx] || '').trim()
      const rating = parseInt(values[ratingIdx] || '0', 10)
      const wordCount = parseInt(values[wordCountIdx] || '0', 10)

      // Check if already exists — if so, just mark as reference
      const existingId = (link && linkToId.get(link)) || (email && emailToId.get(email))
      if (existingId) {
        if (isReference === '1') refUpdateIds.push(existingId)
        skipped++
        continue
      }

      // Skip very short reviews
      if (wordCount < 30) {
        skipped++
        continue
      }

      const seniority = classifySeniority(title)
      const functionalRole = classifyFunctionalRole(title, department)
      const normalizedSize = normalizeCompanySize(companySize, company)
      const isAnonymous = !firstName || isPublic === '0'
      const namePosition = firstName
        ? `${firstName} ${lastName}`.trim() + (title ? ` – ${title}` : '')
        : title || 'Anonymous Reviewer'

      const lead = {
        first_name: firstName || null,
        last_name: lastName || null,
        lead_name_position: namePosition,
        company: company || null,
        company_size: normalizedSize,
        functional_role: functionalRole,
        seniority,
        email: email || null,
        review_link: link || null,
        source: 'trustradius' as const,
        source_detail: 'Reference Candidates CSV',
        is_anonymous: isAnonymous,
        review_is_private: isPublic === '0',
        is_reference_candidate: isReference === '1',
        verbatim_quote: `Review pending enrichment — ${wordCount} words, rated ${rating}/10. See review link for full content.`,
        potential_story_angle: `${title || 'Reviewer'} at ${company || 'Unknown'} — ${department || 'General'} department`,
        priority: null as string | null,
        tone: rating >= 9 ? 'Enthusiastic' : rating >= 7 ? 'Positive' : 'Neutral',
      }

      batch.push(lead)

      if (batch.length >= batchSize) {
        const { error } = await supabase.from('leads').insert(batch)
        if (error) {
          console.error(`Batch insert error at row ${i}:`, error.message)
          errors += batch.length
        } else {
          inserted += batch.length
        }
        batch = []
      }
    }

    // Insert remaining batch
    if (batch.length > 0) {
      const { error } = await supabase.from('leads').insert(batch)
      if (error) {
        console.error('Final batch error:', error.message)
        errors += batch.length
      } else {
        inserted += batch.length
      }
    }

    // Mark existing leads as reference candidates
    if (refUpdateIds.length > 0) {
      // Update in chunks of 100
      for (let i = 0; i < refUpdateIds.length; i += 100) {
        const chunk = refUpdateIds.slice(i, i + 100)
        const { error } = await supabase
          .from('leads')
          .update({ is_reference_candidate: true })
          .in('id', chunk)
        if (error) {
          console.error('Ref update error:', error.message)
        } else {
          updatedRef += chunk.length
        }
      }
    }

    // Cleanup
    await supabase.storage.from('csv-uploads').remove(['reference-candidates.csv'])

    console.log(`Done: ${inserted} inserted, ${skipped} skipped, ${updatedRef} marked as reference, ${errors} errors`)

    return new Response(JSON.stringify({
      success: true,
      inserted,
      skipped,
      updatedExistingAsReference: updatedRef,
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
