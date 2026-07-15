/**
 * Tidy up a stitched-together verbatim review quote for display & easy copying
 * WITHOUT paraphrasing. Stitched review exports concatenate several answers
 * (benefit lists, a lone rating number, "Well Suited" headers, raw HTML, etc.).
 * We only strip non-quote scaffolding and join the remaining verbatim prose with
 * ellipses (…) so what's left is the customer's own words, ready to copy.
 */

// Boilerplate question headers / labels carried over from review platforms.
const HEADER_PATTERNS: RegExp[] = [
  /\bwell suited\b/gi,
  /\bless appropriate\b/gi,
  /\blikelihood to recommend\b/gi,
  /\bwould you recommend\b/gi,
  /\bpros and cons\b/gi,
  /\boverall (?:satisfaction|rating)\b/gi,
  /\bvendor response\b/gi,
  /\balready commented on this\.?/gi,
];

/** Decode common HTML entities and strip tags from review text. */
export function stripHtml(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/**
 * Review exports from TrustRadius (and similar) concatenate a reviewer's
 * answers into one blob shaped like:
 *
 *   **Miro Tool Usage**: Drag-and-drop tools…
 *
 *   **Key Insights**: Value for Price: yes, Features: yes…
 *
 * The `**Header**:` labels and several answer types (rating checklists, "other
 * software" lists, recommend scores) are scaffolding, not the customer's own
 * story. This distills the blob down to the substantive verbatim prose,
 * dropping boilerplate segments and stitching the surviving passages with an
 * ellipsis (…). It never rewords anything — only selects and joins.
 */

// Answer sections that are boilerplate / non-narrative — drop them wholesale.
const BOILERPLATE_HEADERS =
  /^(key insights|other software used|alternatives|likelihood to recommend|usability|business partner)\b/i;

function distillStitchedQuote(raw: string): string {
  // Only engage when the stitched `**Header**:` format is present.
  if (!/\*\*[^*]+\*\*\s*:/.test(raw)) return raw;

  // Split into [ , header1, body1, header2, body2, … ]
  const parts = raw.split(/\*\*([^*]+)\*\*\s*:/);
  const kept: string[] = [];

  for (let i = 1; i < parts.length; i += 2) {
    const header = (parts[i] || '').trim();
    const body = (parts[i + 1] || '')
      // Drop follow-up labels but keep the follow-up answer text.
      .replace(/_Follow-up\s*\([^)]*\):_/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (BOILERPLATE_HEADERS.test(header)) continue;
    // Drop leaked rating checklists ("Value for Price: yes, Features: yes…").
    if (/^value for price\s*:/i.test(body)) continue;
    // Drop lone scores / empty / trivial answers ("9", "No.", "N/A").
    if (!body || /^(\d+(\.\d+)?|no\.?|n\/a|none\.?)$/i.test(body)) continue;
    // Drop very short comma-lists with no real sentence (tool name lists).
    if (body.length < 25 && !/[.!?]/.test(body) && body.includes(',')) continue;

    kept.push(body);
  }

  if (kept.length === 0) return raw;
  // Stitch surviving passages with an ellipsis so gaps read naturally.
  return kept.join(' … ');
}

/**
 * Produce a clean, copy-ready verbatim quote: HTML stripped, review question
 * headers and stray rating numbers removed, whitespace collapsed.
 */
export function cleanVerbatimQuote(raw: string): string {
  if (!raw) return raw;

  let text = stripHtml(distillStitchedQuote(raw));

  // Remove review-platform question headers/labels.
  for (const pattern of HEADER_PATTERNS) {
    text = text.replace(pattern, ' ');
  }

  // Remove lone rating numbers (1-10) carried over from concatenated review
  // answers (Likelihood-to-Recommend / scenario scores). We strip a standalone
  // integer bounded by whitespace, UNLESS it's part of a percentage, an "x"
  // multiplier, a range ("8 to 9"), or directly followed by a unit/word it
  // quantifies ("3 teams", "5 hours") — those stay because they're real prose.
  text = text.replace(
    /\s(?:10|[1-9])\s(?!(?:to|x|%|percent|hours?|days?|weeks?|months?|minutes?|years?|teams?|people|times?|out of|\/)\b)/gi,
    ' '
  );


  // Collapse whitespace.
  text = text.replace(/\s+/g, ' ').trim();

  // Drop a leading orphan punctuation left by removals.
  text = text.replace(/^[.,;:!?\s]+/, '').trim();

  return text;
}

export function formatVerbatimQuote(raw: string, maxLength = 360): string {
  if (!raw) return raw;

  const text = cleanVerbatimQuote(raw);

  if (text.length <= maxLength) return text;

  // Trim on a sentence boundary at or before maxLength when possible.
  const slice = text.slice(0, maxLength);
  const lastBoundary = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? ')
  );

  let trimmed: string;
  if (lastBoundary > maxLength * 0.5) {
    trimmed = slice.slice(0, lastBoundary + 1); // keep the punctuation
  } else {
    // Fall back to last whole word
    const lastSpace = slice.lastIndexOf(' ');
    trimmed = (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).replace(/[.,;:!?]+$/, '');
  }

  return `${trimmed.trim()} …`;
}
