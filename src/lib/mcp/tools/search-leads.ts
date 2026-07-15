import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

function supabaseForUser(ctx: ToolContext) {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

export default defineTool({
  name: "search_leads",
  title: "Search leads",
  description:
    "Search customer advocacy leads by keyword and optional filters (company, priority, source, geo, use case). Returns matching leads the signed-in user is allowed to see.",
  inputSchema: {
    query: z
      .string()
      .optional()
      .describe("Keyword to match in company, quote, story angle, or role."),
    company: z.string().optional().describe("Filter by company name (partial match)."),
    priority: z
      .enum(["Strong", "Medium", "Weak"])
      .optional()
      .describe("Filter by lead priority."),
    source: z
      .enum(["sidekick", "gong", "both", "trustradius", "g2"])
      .optional()
      .describe("Filter by lead source."),
    geo: z
      .enum(["AMER", "EMEA", "APAC", "LATAM", "Unknown"])
      .optional()
      .describe("Filter by geographic region."),
    use_case: z.string().optional().describe("Filter by primary use case (partial match)."),
    limit: z.number().int().min(1).max(100).default(25).describe("Max rows to return."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };

    const supabase = supabaseForUser(ctx);
    let q = supabase
      .from("leads")
      .select(
        "id, company, lead_name_position, functional_role, seniority, company_size, priority, primary_use_case, primary_marketing_tag, verbatim_quote, potential_story_angle, source, geo, review_link, created_at",
      )
      .limit(input.limit ?? 25);

    if (input.company) q = q.ilike("company", `%${input.company}%`);
    if (input.priority) q = q.eq("priority", input.priority);
    if (input.source) q = q.eq("source", input.source);
    if (input.geo) q = q.eq("geo", input.geo);
    if (input.use_case) q = q.ilike("primary_use_case", `%${input.use_case}%`);
    if (input.query) {
      const term = input.query.replace(/[%,]/g, " ");
      q = q.or(
        `company.ilike.%${term}%,verbatim_quote.ilike.%${term}%,potential_story_angle.ilike.%${term}%,lead_name_position.ilike.%${term}%`,
      );
    }

    const { data, error } = await q;
    if (error)
      return { content: [{ type: "text", text: error.message }], isError: true };

    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { count: data?.length ?? 0, leads: data ?? [] },
    };
  },
});
