

## Import Andres Julian as a new TrustRadius lead

Insert one new lead into the `leads` table with the review data provided earlier and the TrustRadius URL.

**Lead record:**
- `lead_name_position`: "Andres Julian, Head of Innovation"
- `first_name`: "Andres", `last_name`: "Julian"
- `company`: "Onegolive Services", `company_size`: "Small-business"
- `functional_role`: "Engineering", `seniority`: "Senior/Decision-Adjacent"
- `priority`: "Strong", `source`: "trustradius"
- `primary_use_case`: "Ideation & Workshops"
- `primary_marketing_tag`: "AI & Intelligent Workflows"
- `review_link`: `https://www.trustradius.com/reviews/miro-2026-02-23-00-20-06`
- `verbatim_quote`: Full review text (use cases, pros/cons, tool usage, ROI, key insights)
- `potential_story_angle`: Innovation leader using AI Workflows and Sidekick to bridge technical and product teams, reducing tool overload and software tech debt
- `case_study_candidate`: true
- `video_worthy`: false
- `is_anonymous`: false, `review_is_private`: false

Single SQL migration to insert the row.

