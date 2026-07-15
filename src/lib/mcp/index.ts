import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchLeadsTool from "./tools/search-leads";
import getLeadTool from "./tools/get-lead";
import getLeadsSummaryTool from "./tools/get-leads-summary";

// The OAuth issuer must be the direct Supabase host, built from the project ref
// (never SUPABASE_URL, which may be a proxy). Vite inlines this at build time so
// the module stays import-safe (no runtime env read).
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "advocacy-roi-mcp",
  title: "Customer Advocacy ROI",
  version: "0.1.0",
  instructions:
    "Tools for the Customer Advocacy ROI dashboard. Use `search_leads` to find advocacy leads by keyword or filters, `get_lead` to read a single lead's full detail, and `get_leads_summary` for aggregate counts. All data respects the signed-in user's permissions.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [searchLeadsTool, getLeadTool, getLeadsSummaryTool],
});
