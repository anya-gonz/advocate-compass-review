import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";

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

function tally(rows: Array<Record<string, unknown>>, key: string) {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const v = (r[key] ?? "Unknown") as string;
    out[v] = (out[v] ?? 0) + 1;
  }
  return out;
}

export default defineTool({
  name: "get_leads_summary",
  title: "Get leads summary",
  description:
    "Return aggregate counts of the leads the signed-in user can see, broken down by priority, source, geo, and company size.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };

    const { data, error } = await supabaseForUser(ctx)
      .from("leads")
      .select("priority, source, geo, company_size")
      .range(0, 9999);

    if (error)
      return { content: [{ type: "text", text: error.message }], isError: true };

    const rows = data ?? [];
    const summary = {
      total: rows.length,
      by_priority: tally(rows, "priority"),
      by_source: tally(rows, "source"),
      by_geo: tally(rows, "geo"),
      by_company_size: tally(rows, "company_size"),
    };

    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      structuredContent: summary,
    };
  },
});
