import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(url, key)

    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace('Bearer ', '')
    const { data: ud } = await supabase.auth.getUser(token)
    if (!ud?.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', ud.user.id).eq('role', 'admin').maybeSingle()
    if (!roleData) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    const body = await req.json()
    const links: string[] = body.review_links || []
    if (!Array.isArray(links) || links.length === 0) {
      return new Response(JSON.stringify({ error: 'review_links required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    let updated = 0
    const chunk = 500
    for (let i = 0; i < links.length; i += chunk) {
      const slice = links.slice(i, i + chunk)
      const { error, count } = await supabase
        .from('leads')
        .update({ is_reference_candidate: true, review_is_private: true, is_whitelabeled: true }, { count: 'exact' })
        .in('review_link', slice)
      if (error) {
        console.error('update error', error.message)
        return new Response(JSON.stringify({ error: error.message, updated }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }
      updated += count || 0
    }

    return new Response(JSON.stringify({ success: true, updated, total_links: links.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
