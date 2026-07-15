import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

interface CSVRow {
  userName: string;
  reviewLink: string;
  company?: string;
  companySize?: string;
  industry?: string;
}

// Allowed review platform domains
const ALLOWED_DOMAINS = [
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

    const isAllowed = ALLOWED_DOMAINS.some(domain =>
      hostname === domain || hostname.endsWith('.' + domain)
    )
    if (!isAllowed) return false

    return true
  } catch {
    return false
  }
}

function parseCSV(csvText: string): CSVRow[] {
  const lines = csvText.split('\n')
  if (lines.length < 2) return []
  
  const headerLine = lines[0]
  const headers = parseCSVLine(headerLine)
  
  const userNameIdx = headers.findIndex(h => 
    h.toLowerCase().includes('user name') || 
    h.toLowerCase() === 'username'
  )
  const reviewLinkIdx = headers.findIndex(h => 
    h.toLowerCase().includes('review link')
  )
  const companyIdx = headers.findIndex(h => 
    h.toLowerCase().includes('reviewer company') ||
    h.toLowerCase() === 'company'
  )
  const companySizeIdx = headers.findIndex(h => 
    h.toLowerCase().includes('company size')
  )
  const industryIdx = headers.findIndex(h => 
    h.toLowerCase() === 'industry'
  )
  
  console.log('Found columns:', { userNameIdx, reviewLinkIdx, companyIdx, companySizeIdx, industryIdx })
  
  if (userNameIdx === -1 || reviewLinkIdx === -1) {
    console.error('Required columns not found. Headers:', headers)
    return []
  }
  
  const rows: CSVRow[] = []
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    
    const values = parseCSVLine(line)
    const userName = values[userNameIdx]?.trim() || ''
    const reviewLink = values[reviewLinkIdx]?.trim() || ''
    
    if (userName && reviewLink && reviewLink.startsWith('http')) {
      // Validate URL against allowed domains
      if (!isValidReviewUrl(reviewLink)) {
        console.warn(`Rejecting invalid/disallowed URL: ${reviewLink}`)
        continue
      }
      rows.push({
        userName,
        reviewLink,
        company: companyIdx !== -1 ? values[companyIdx]?.trim() : undefined,
        companySize: companySizeIdx !== -1 ? values[companySizeIdx]?.trim() : undefined,
        industry: industryIdx !== -1 ? values[industryIdx]?.trim() : undefined,
      })
    }
  }
  
  return rows
}

function parseCSVLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current)
      current = ''
    } else {
      current += char
    }
  }
  result.push(current)
  
  return result
}

// Normalize name for matching (handle special chars, accents, etc.)
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Extract first and last name from full name
function extractNames(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/)
  const firstName = parts[0] || ''
  const lastName = parts.slice(1).join(' ') || ''
  return { firstName, lastName }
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

    const { csvData } = await req.json()
    
    if (!csvData || !Array.isArray(csvData) || csvData.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: 'csvData array is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Parse all CSV data
    const allRows: CSVRow[] = []
    for (const csv of csvData) {
      const rows = parseCSV(csv)
      allRows.push(...rows)
      console.log(`Parsed ${rows.length} rows from CSV`)
    }
    
    console.log(`Total parsed rows: ${allRows.length}`)

    // Get leads missing review links
    const { data: leads, error: fetchError } = await supabase
      .from('leads')
      .select('id, lead_name_position, first_name, last_name, company, review_link')
      .or('review_link.is.null,review_link.eq.')

    if (fetchError) {
      console.error('Error fetching leads:', fetchError)
      return new Response(
        JSON.stringify({ success: false, error: 'Failed to fetch leads' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log(`Found ${leads?.length || 0} leads missing review links`)

    const updates: { id: string; review_link: string; company?: string }[] = []
    const matched: string[] = []
    const unmatched: string[] = []

    for (const lead of leads || []) {
      const leadNameParts = lead.lead_name_position?.split(',') || []
      const leadFullName = leadNameParts[0]?.trim() || ''
      const normalizedLeadName = normalizeName(leadFullName)
      
      const altName = normalizeName(`${lead.first_name || ''} ${lead.last_name || ''}`.trim())
      
      let matchedRow: CSVRow | undefined
      
      for (const row of allRows) {
        const normalizedCsvName = normalizeName(row.userName)
        
        if (normalizedCsvName === normalizedLeadName || normalizedCsvName === altName) {
          matchedRow = row
          break
        }
        
        const csvNames = extractNames(row.userName)
        const leadNames = extractNames(leadFullName)
        
        if (
          csvNames.firstName && leadNames.firstName &&
          normalizeName(csvNames.firstName) === normalizeName(leadNames.firstName) &&
          csvNames.lastName && leadNames.lastName &&
          normalizeName(csvNames.lastName) === normalizeName(leadNames.lastName)
        ) {
          matchedRow = row
          break
        }
      }
      
      if (matchedRow) {
        updates.push({
          id: lead.id,
          review_link: matchedRow.reviewLink,
          company: matchedRow.company && !lead.company ? matchedRow.company : undefined,
        })
        matched.push(`${leadFullName} -> ${matchedRow.reviewLink}`)
      } else {
        unmatched.push(leadFullName)
      }
    }

    console.log(`Matched: ${matched.length}, Unmatched: ${unmatched.length}`)

    let updatedCount = 0
    for (const update of updates) {
      const updateData: Record<string, string> = { review_link: update.review_link }
      if (update.company) {
        updateData.company = update.company
      }
      
      const { error: updateError } = await supabase
        .from('leads')
        .update(updateData)
        .eq('id', update.id)

      if (updateError) {
        console.error(`Error updating lead ${update.id}:`, updateError)
      } else {
        updatedCount++
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Updated ${updatedCount} leads with review links`,
        matched,
        unmatched,
        totalParsed: allRows.length,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('Error in import-review-links:', error)
    return new Response(
      JSON.stringify({ success: false, error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
