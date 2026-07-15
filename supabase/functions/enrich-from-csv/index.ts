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
  if (/\b(consultant|analyst|engineer|developer|designer|specialist|coordinator|executive|administrator|advisor|planner|researcher|scientist|product\s*designer|project\s*manager|data\s*analyst|data\s*engineer|sales\s*executive|business\s*development)\b/.test(t)) return 'Mid-level'
  if (/\b(junior|jr\.?|associate|entry|intern|trainee|assistant|graduate|grad\b)\b/.test(t)) return 'Junior'
  return 'Not specified'
}

// Well-known enterprise companies (>1000 employees) that should never be Small-business
const KNOWN_ENTERPRISE_COMPANIES = new Set([
  'ikea', 'google', 'microsoft', 'amazon', 'apple', 'meta', 'facebook', 'netflix',
  'salesforce', 'oracle', 'sap', 'ibm', 'intel', 'cisco', 'adobe', 'vmware',
  'dell', 'hp', 'hewlett packard', 'samsung', 'sony', 'toyota', 'volkswagen',
  'siemens', 'bosch', 'philips', 'unilever', 'nestle', 'procter & gamble', 'p&g',
  'johnson & johnson', 'pfizer', 'roche', 'novartis', 'merck', 'bayer',
  'accenture', 'deloitte', 'mckinsey', 'kpmg', 'pwc', 'ey', 'ernst & young',
  'jpmorgan', 'goldman sachs', 'morgan stanley', 'bank of america', 'citigroup',
  'hsbc', 'barclays', 'deutsche bank', 'ubs', 'credit suisse',
  'uber', 'airbnb', 'spotify', 'shopify', 'stripe', 'slack', 'zoom',
  'atlassian', 'jira', 'confluence', 'figma', 'canva', 'notion', 'asana',
  'tesla', 'spacex', 'boeing', 'airbus', 'lockheed martin',
  'coca-cola', 'pepsi', 'pepsico', 'nike', 'adidas', 'lvmh', 'loreal', "l'oreal",
  'walmart', 'target', 'costco', 'home depot', 'lowes',
  'disney', 'warner bros', 'paramount', 'comcast', 'nbc', 'fox',
  'visa', 'mastercard', 'paypal', 'american express', 'amex',
  'ge', 'general electric', 'general motors', 'ford', 'honda', 'bmw', 'mercedes',
  'schneider electric', 'abb', 'honeywell', 'caterpillar', '3m',
  'linkedin', 'twitter', 'x corp', 'bytedance', 'tiktok', 'tencent', 'alibaba',
  'baidu', 'huawei', 'xiaomi', 'lenovo',
  'miro', 'datadog', 'snowflake', 'palantir', 'twilio', 'okta', 'cloudflare',
  'mongodb', 'elastic', 'splunk', 'servicenow', 'workday', 'zendesk',
  'hubspot', 'docusign', 'dropbox', 'box', 'airtable',
])

function isKnownEnterprise(companyName: string): boolean {
  if (!companyName) return false
  const normalized = companyName.toLowerCase().trim()
  if (KNOWN_ENTERPRISE_COMPANIES.has(normalized)) return true
  // Also check if company name contains a known enterprise name
  for (const known of KNOWN_ENTERPRISE_COMPANIES) {
    if (normalized.includes(known) || known.includes(normalized)) return true
  }
  return false
}

function normalizeCompanySize(size: string, companyName?: string): string {
  // Check well-known companies first
  if (companyName && isKnownEnterprise(companyName)) return 'Enterprise'
  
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
      .download('g2-export.csv')

    if (downloadErr || !fileData) {
      console.error('Download error:', downloadErr)
      return new Response(JSON.stringify({ error: 'Failed to download CSV from storage' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const csvText = await fileData.text()
    const lines = csvText.split('\n').filter((l: string) => l.trim())
    const headers = parseCSVLine(lines[0]).map((h: string) => h.toLowerCase().replace(/\s+/g, '_'))

    console.log(`CSV has ${lines.length} lines, ${headers.length} columns`)
    console.log('First 5 headers:', headers.slice(0, 5))

    const getIdx = (names: string[]): number => {
      for (const name of names) {
        const normalized = name.toLowerCase().replace(/\s+/g, '_')
        const idx = headers.findIndex((h: string) => h.includes(normalized))
        if (idx !== -1) return idx
      }
      return -1
    }

    const emailIdx = getIdx(['user_email'])
    const reviewLinkIdx = getIdx(['review_link'])
    const companyIdx = getIdx(['reviewer_company'])
    const companySizeIdx = getIdx(['company_size'])
    const roleIdx = getIdx(['what_is_your_primary_role'])
    const userNameIdx = getIdx(['user_name'])
    const industryIdx = getIdx(['industry'])
    const isPublicIdx = getIdx(['is_public'])
    const anonFlagIdx = getIdx(['anonymous_flag'])

    console.log(`Indices - email:${emailIdx} link:${reviewLinkIdx} company:${companyIdx} size:${companySizeIdx} role:${roleIdx} name:${userNameIdx}`)

    // Build lookup maps from CSV
    const byEmail = new Map<string, { company: string; companySize: string; role: string; userName: string }>()
    const byLink = new Map<string, { company: string; companySize: string; role: string; userName: string }>()

    let csvParsed = 0
    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i])
      
      // Skip non-public
      if (isPublicIdx !== -1 && (values[isPublicIdx] || '').toLowerCase() !== 'yes') continue
      // Skip anonymous
      if (anonFlagIdx !== -1 && (values[anonFlagIdx] || '').toLowerCase() === 'anonymous') continue

      const email = (values[emailIdx] || '').trim().toLowerCase()
      const reviewLink = (values[reviewLinkIdx] || '').trim()
      const company = (values[companyIdx] || '').trim()
      const companySize = (values[companySizeIdx] || '').trim()
      const role = (values[roleIdx] || '').trim()
      const userName = (values[userNameIdx] || '').trim()

      const row = { company, companySize, role, userName }
      if (email) byEmail.set(email, row)
      if (reviewLink) byLink.set(reviewLink, row)
      csvParsed++
    }

    console.log(`Built lookup maps: ${byEmail.size} by email, ${byLink.size} by link (from ${csvParsed} rows)`)

    // Fetch ALL leads (not just ones missing data - we want comprehensive matching)
    const { data: leads, error: fetchErr } = await supabase
      .from('leads')
      .select('id, email, review_link, company, functional_role, company_size, seniority, lead_name_position, first_name, last_name')

    if (fetchErr) {
      console.error('Fetch error:', fetchErr)
      return new Response(JSON.stringify({ error: fetchErr.message }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    console.log(`Fetched ${leads?.length || 0} leads from database`)

    let enriched = 0
    let noMatch = 0
    let noUpdate = 0

    for (const lead of (leads || [])) {
      let csvRow = null
      if (lead.review_link) csvRow = byLink.get(lead.review_link)
      if (!csvRow && lead.email) csvRow = byEmail.get(lead.email.toLowerCase())

      if (!csvRow) {
        noMatch++
        continue
      }

      const updates: Record<string, string> = {}

      if (!lead.company && csvRow.company) updates.company = csvRow.company
      if (!lead.functional_role && csvRow.role) updates.functional_role = csvRow.role
      const effectiveCompany = lead.company || csvRow.company
      if (!lead.company_size || lead.company_size === 'Small-business') {
        const normalized = normalizeCompanySize(csvRow.companySize, effectiveCompany)
        if (normalized !== lead.company_size) updates.company_size = normalized
      }
      if ((!lead.seniority || lead.seniority === 'Not specified') && csvRow.role) {
        const newSeniority = classifySeniority(csvRow.role)
        if (newSeniority !== 'Not specified') updates.seniority = newSeniority
      }
      if (lead.lead_name_position && !lead.lead_name_position.includes(',') && csvRow.role) {
        updates.lead_name_position = `${lead.lead_name_position}, ${csvRow.role}`
      }
      if (!lead.first_name && csvRow.userName) {
        const parts = csvRow.userName.split(' ')
        updates.first_name = parts[0]
        if (parts.length > 1) updates.last_name = parts.slice(1).join(' ')
      }

      if (Object.keys(updates).length > 0) {
        const { error: updateErr } = await supabase
          .from('leads')
          .update(updates)
          .eq('id', lead.id)

        if (updateErr) {
          console.error(`Update error for ${lead.id}:`, updateErr.message)
        } else {
          enriched++
        }
      } else {
        noUpdate++
      }
    }

    console.log(`Done: ${enriched} enriched, ${noMatch} no match, ${noUpdate} already complete`)

    // Clean up temp file
    await supabase.storage.from('csv-uploads').remove(['g2-export.csv'])

    return new Response(JSON.stringify({
      success: true,
      enriched,
      noMatch,
      noUpdate,
      totalCsvRows: csvParsed,
      totalLeads: leads?.length || 0,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
