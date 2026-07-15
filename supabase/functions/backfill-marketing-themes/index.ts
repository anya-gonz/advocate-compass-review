import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const THEMES = [
  "EPD Leadership & Unified Execution",
  "Business & Product Acceleration",
  "AI & Intelligent Workflows",
  "Cross-functional Collaboration",
  "Remote & Hybrid Collaboration",
  "Strategic Planning & Alignment",
  "Visual Thinking & Process Mapping",
  "Tool Consolidation",
  "Customer Experience & Engagement",
  "Integrations & Ecosystem",
  "Competitor Displacement",
  "Flows",
];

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
      .select("id, primary_use_case, verbatim_quote, potential_story_angle")
      .is("primary_marketing_tag", null)
      .limit(limit);

    if (error) throw error;
    if (!leads || leads.length === 0) {
      return new Response(JSON.stringify({ processed: 0, message: "Done" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const chunks: typeof leads[] = [];
    for (let i = 0; i < leads.length; i += 20) chunks.push(leads.slice(i, i + 20));

    let processed = 0;
    for (const chunk of chunks) {
      const items = chunk.map((l) => ({
        id: l.id,
        use_case: l.primary_use_case || "",
        quote: (l.verbatim_quote || "").slice(0, 600),
        angle: (l.potential_story_angle || "").slice(0, 200),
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
                "You classify Miro customer review quotes into ONE marketing theme. Pick the BEST single theme from the allowed list based on the quote, use case, and story angle. Themes:\n" +
                "- EPD Leadership & Unified Execution: cross-functional EPD (eng/product/design) velocity, triad, outcome roadmaps\n" +
                "- Business & Product Acceleration: time-to-value, PLG, faster shipping, business outcomes, ROI\n" +
                "- AI & Intelligent Workflows: AI assistants, sidekicks, copilots, automation, agentic workflows\n" +
                "- Cross-functional Collaboration: cross-team alignment, shared whiteboard work across functions\n" +
                "- Remote & Hybrid Collaboration: distributed teams, remote/hybrid, async\n" +
                "- Strategic Planning & Alignment: OKRs, roadmapping, strategy alignment, planning\n" +
                "- Visual Thinking & Process Mapping: diagramming, flowcharts, systems/process mapping, wireframes\n" +
                "- Tool Consolidation: replacing multiple tools, single pane of glass, all-in-one workspace\n" +
                "- Customer Experience & Engagement: CX, customer journey, engagement\n" +
                "- Integrations & Ecosystem: Miro + 3rd party tools (Jira, Confluence, etc., NOT Figma/Lucid which are competitors)\n" +
                "- Competitor Displacement: switched from / replaced / migrated FROM a competitor (Figma, Lucidchart, Mural, Whimsical)\n" +
                "- Flows: ONLY when quote explicitly mentions Miro Flows feature\n" +
                "Return ONLY via the tool call.",
            },
            { role: "user", content: `Classify each:\n${JSON.stringify(items)}` },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "classify_themes",
                description: "Return marketing theme per lead id",
                parameters: {
                  type: "object",
                  properties: {
                    results: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          theme: { type: "string", enum: THEMES },
                        },
                        required: ["id", "theme"],
                      },
                    },
                  },
                  required: ["results"],
                },
              },
            },
          ],
          tool_choice: { type: "function", function: { name: "classify_themes" } },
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
      const results: { id: string; theme: string }[] = parsed.results || [];

      for (const r of results) {
        if (!THEMES.includes(r.theme)) continue;
        const { error: upErr } = await supabase
          .from("leads")
          .update({ primary_marketing_tag: r.theme })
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
