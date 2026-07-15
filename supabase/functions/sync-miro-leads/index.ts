import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface MiroTableRow {
  id: string;
  cells: Array<{
    columnTitle: string;
    value: string | string[];
  }>;
}

interface Lead {
  miro_row_id: string;
  lead_name_position: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  functional_role: string | null;
  company: string | null;
  company_size: string | null;
  seniority: string | null;
  priority: string | null;
  primary_use_case: string | null;
  primary_marketing_tag: string | null;
  potential_story_angle: string;
  verbatim_quote: string;
  case_study_candidate: boolean;
  video_worthy: boolean;
  source: string;
  source_detail: string | null;
  review_link: string | null;
  gong_link: string | null;
  tone: string | null;
  gong_verbatim_quote: string | null;
  gong_story_angle: string | null;
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Verify authentication
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) {
      console.error('Auth error:', authError)
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check if user is admin
    const { data: roleData } = await supabaseClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single()

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'Only admins can sync leads' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get board ID and table ID from request body
    const { boardId, tableId } = await req.json()
    
    if (!boardId || !tableId) {
      return new Response(
        JSON.stringify({ error: 'boardId and tableId are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const miroToken = Deno.env.get('MIRO_ACCESS_TOKEN')
    if (!miroToken) {
      return new Response(
        JSON.stringify({ error: 'Miro access token not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    console.log(`Fetching leads from Miro board: ${boardId}, table: ${tableId}`)

    // Fetch all rows from Miro table with pagination
    let allRows: MiroTableRow[] = []
    let cursor: string | null = null
    
    do {
      const url = new URL(`https://api.miro.com/v2/boards/${boardId}/items/${tableId}/data`)
      url.searchParams.set('limit', '100')
      if (cursor) {
        url.searchParams.set('cursor', cursor)
      }

      const response = await fetch(url.toString(), {
        headers: {
          'Authorization': `Bearer ${miroToken}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('Miro API error:', errorText)
        throw new Error('Failed to fetch data from Miro. Please try again.')
      }

      const data = await response.json()
      allRows = [...allRows, ...(data.rows || [])]
      cursor = data.cursor || null
      
      console.log(`Fetched ${data.rows?.length || 0} rows, total: ${allRows.length}`)
    } while (cursor)

    console.log(`Total rows fetched: ${allRows.length}`)

    // Parse rows into leads
    const leads: Lead[] = allRows.map((row) => {
      const normalizeTitle = (title: string) => title.trim().toLowerCase()

      const getCellValue = (...titles: string[]): string => {
        for (const title of titles) {
          const target = normalizeTitle(title)
          const cell = row.cells.find((c) => normalizeTitle(c.columnTitle) === target)
          if (!cell) continue
          const raw = Array.isArray(cell.value) ? cell.value.join(', ') : (cell.value ?? '')
          const cleaned = String(raw).trim()
          if (cleaned) return cleaned
        }
        return ''
      }

      const isCompanySizeLabel = (value: string) => {
        const v = value.trim().toLowerCase()
        return (
          v === 'enterprise' ||
          v === 'mid-market' ||
          v === 'mid market' ||
          v === 'midmarket' ||
          v === 'small-business' ||
          v === 'small business' ||
          v === 'smb'
        )
      }

      const parseBoolean = (val: string): boolean => {
        return val.toLowerCase() === 'yes' || val.toLowerCase() === 'true' || val === '1'
      }

      return {
        miro_row_id: row.id,
        lead_name_position: getCellValue('Lead (Name/Position)') || null,
        first_name: getCellValue('First Name') || null,
        last_name: getCellValue('Last Name') || null,
        email: getCellValue('Email') || null,
        functional_role: getCellValue('Functional Role') || null,
        company: (() => {
          const raw = getCellValue(
            'Reviewer Company',
            'Company Name',
            'Account',
            'Account Name',
            'Organization',
            'Organisation',
            'Company'
          )
          if (!raw) return null
          // Guard against the common mis-mapping where company ends up being the company size label.
          return isCompanySizeLabel(raw) ? null : raw
        })(),
        company_size: getCellValue('Company Size') || null,
        seniority: getCellValue('Seniority') || null,
        priority: getCellValue('Priority') || null,
        primary_use_case: getCellValue('Primary Use Case') || null,
        primary_marketing_tag: getCellValue('Primary Marketing Tag') || null,
        potential_story_angle: getCellValue('Potential Story Angle') || 'No story angle provided',
        verbatim_quote: getCellValue('Verbatim Quote') || 'No quote provided',
        case_study_candidate: parseBoolean(getCellValue('Case Study Candidate')),
        video_worthy: parseBoolean(getCellValue('Video Worthy')),
        source: 'trustradius',
        source_detail: getCellValue('Source Detail') || 'TrustRadius Review',
        review_link: getCellValue('Review Link') || null,
        gong_link: getCellValue('Gong Link') || null,
        tone: getCellValue('Tone') || null,
        gong_verbatim_quote: getCellValue('Gong Verbatim Quote') || null,
        gong_story_angle: getCellValue('Gong Story Angle') || null,
      }
    })

    // Use service role to upsert leads
    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Upsert leads using miro_row_id as the unique key
    const { data: upsertedLeads, error: upsertError } = await serviceClient
      .from('leads')
      .upsert(leads, { 
        onConflict: 'miro_row_id',
        ignoreDuplicates: false 
      })
      .select()

    if (upsertError) {
      console.error('Upsert error:', upsertError)
      throw upsertError
    }

    console.log(`Successfully synced ${leads.length} leads`)

    return new Response(
      JSON.stringify({ 
        success: true, 
        synced: leads.length,
        message: `Successfully synced ${leads.length} leads from Miro`
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    )
  } catch (error) {
    console.error('Sync error:', error)
    return new Response(
      JSON.stringify({ error: 'Sync failed. Please try again or contact support.' }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    )
  }
})