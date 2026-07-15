import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID = ["AMER", "EMEA", "APAC", "LATAM", "Unknown"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Require an authenticated admin user
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: userData } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleData) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    const body = await req.json().catch(() => ({}));
    const limit = Math.min(Number(body.limit) || 200, 500);

    const { data: leads, error } = await supabase
      .from("leads")
      .select("id, company, source_detail, lead_name_position, verbatim_quote")
      .is("geo", null)
      .not("company", "is", null)
      .limit(limit);

    if (error) throw error;
    if (!leads || leads.length === 0) {
      return new Response(JSON.stringify({ processed: 0, message: "No leads need backfilling" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Batch into chunks of 25
    const chunks: typeof leads[] = [];
    for (let i = 0; i < leads.length; i += 25) chunks.push(leads.slice(i, i + 25));

    let processed = 0;
    for (const chunk of chunks) {
      const items = chunk.map((l) => ({
        id: l.id,
        company: l.company,
        hint: (l.source_detail || "").slice(0, 80),
      }));

      const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            {
              role: "system",
              content:
                "You classify companies into geographic regions for headquarters location. Use only: AMER (North & South America excl. LATAM countries; treat US/Canada as AMER), EMEA (Europe, Middle East, Africa), APAC (Asia-Pacific incl. Australia/NZ/India), LATAM (Mexico, Central & South America). If truly unknown, use 'Unknown'. Return ONLY via the tool call.",
            },
            { role: "user", content: `Classify each:\n${JSON.stringify(items)}` },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "classify_geo",
                description: "Return geo region per lead id",
                parameters: {
                  type: "object",
                  properties: {
                    results: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          geo: { type: "string", enum: VALID },
                        },
                        required: ["id", "geo"],
                      },
                    },
                  },
                  required: ["results"],
                },
              },
            },
          ],
          tool_choice: { type: "function", function: { name: "classify_geo" } },
        }),
      });

      if (!aiResp.ok) {
        const t = await aiResp.text();
        console.error("AI error", aiResp.status, t);
        if (aiResp.status === 429 || aiResp.status === 402) {
          return new Response(
            JSON.stringify({ error: aiResp.status === 429 ? "Rate limited" : "Credits required", processed }),
            { status: aiResp.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        continue;
      }

      const data = await aiResp.json();
      const args = data.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
      if (!args) continue;
      const parsed = JSON.parse(args);
      const results: { id: string; geo: string }[] = parsed.results || [];

      for (const r of results) {
        if (!VALID.includes(r.geo)) continue;
        const { error: upErr } = await supabase
          .from("leads")
          .update({ geo: r.geo })
          .eq("id", r.id);
        if (!upErr) processed++;
      }
    }

    return new Response(JSON.stringify({ processed, total: leads.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
