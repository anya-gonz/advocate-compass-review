import { useState } from 'react';
import { ExternalLink, Video, Headphones, MessageSquare, FileText, Diamond, Sparkles, Mail, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card';
import type { Lead } from '@/types/leads';
import type { LeadNomination, NominationType, WebsiteQuoteStatus } from '@/types/nominations';
import { getLeadCategories, getCategoryStyle } from '@/lib/useCaseMapping';
import { isDiamondLead, isNewThisWeek } from '@/types/leads';
import { NominationPopover } from '@/components/NominationPopover';
import { cn } from '@/lib/utils';
import { formatVerbatimQuote, cleanVerbatimQuote, stripHtml } from '@/lib/quoteFormatting';
import { inferIndustry } from '@/lib/industry';
import { getIndustryGroup } from '@/lib/industryGroups';


interface LeadCardProps {
  lead: Lead;
  compact?: boolean;
  showFullQuote?: boolean;
  nominations?: LeadNomination[];
  isAdmin?: boolean;
  onToggleNomination?: (leadId: string, type: NominationType) => void;
  onUpdateWebsiteQuoteStatus?: (nominationId: string, status: WebsiteQuoteStatus) => void;
  onUpdateCuratedQuote?: (nominationId: string, curatedQuote: string | null) => void;
  onUpdateLinkedinUrl?: (nominationId: string, linkedinUrl: string | null) => void;
}

export function LeadCard({ lead, compact = false, showFullQuote = false, nominations = [], isAdmin = false, onToggleNomination, onUpdateWebsiteQuoteStatus, onUpdateCuratedQuote, onUpdateLinkedinUrl }: LeadCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyQuote = () => {
    const webNom = nominations.find((n) => n.nomination_type === 'Website Quote');
    const base = webNom?.curated_quote || lead.verbatim_quote;
    navigator.clipboard.writeText(`"${formatVerbatimQuote(base)}"`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };


  const HIGHLIGHT_PHRASES: Record<string, string> = {
    'Because it integrates with our stack and Jira, the architecture is always accurate': 'Because it integrates with our stack and Jira, the architecture is always accurate',
  };

  const renderQuoteWithHighlight = (quote: string) => {
    for (const phrase of Object.keys(HIGHLIGHT_PHRASES)) {
      const idx = quote.indexOf(phrase);
      if (idx !== -1) {
        return (
          <>
            "{quote.slice(0, idx)}
            <strong className="font-semibold text-foreground">{phrase}</strong>
            {quote.slice(idx + phrase.length)}"
          </>
        );
      }
    }
    return <>"{quote}"</>;
  };

  const categories = getLeadCategories(lead);
  const isNew = isNewThisWeek(lead);

  const isCompanySizeLabel = (value: string | null | undefined) => {
    if (!value) return false;
    const v = value.trim().toLowerCase();
    return (
      v === 'enterprise' ||
      v === 'mid-market' ||
      v === 'mid market' ||
      v === 'midmarket' ||
      v === 'small-business' ||
      v === 'small business' ||
      v === 'smb'
    );
  };
  
  const getInitials = () => {
    if (lead.first_name && lead.last_name) {
      return `${lead.first_name[0]}${lead.last_name[0]}`.toUpperCase();
    }
    if (lead.lead_name_position) {
      const parts = lead.lead_name_position.split(' ');
      return parts.slice(0, 2).map(p => p[0]).join('').toUpperCase();
    }
    if (lead.functional_role) {
      return lead.functional_role.substring(0, 2).toUpperCase();
    }
    return 'LD';
  };

  const getDisplayName = () => {
    if (lead.first_name && lead.last_name) {
      return `${lead.first_name} ${lead.last_name}`;
    }
    if (lead.lead_name_position) {
      return lead.lead_name_position.split(',')[0];
    }
    return lead.functional_role || 'Unknown Lead';
  };

  // Generic role labels that shouldn't be displayed as job titles
  const isGenericRoleLabel = (role: string | null | undefined) => {
    if (!role) return true;
    const generic = ['user', 'admin', 'administrator', 'member', 'customer', 'reviewer', 'verified user'];
    return generic.includes(role.trim().toLowerCase());
  };

  const getPosition = () => {
    // Try to extract job title from lead_name_position
    if (lead.lead_name_position) {
      // Try comma separator first (e.g. "Name, Title")
      const commaParts = lead.lead_name_position.split(',');
      if (commaParts.length > 1) {
        const position = commaParts.slice(1).join(',').trim();
        if (!isGenericRoleLabel(position)) {
          return position;
        }
      }
      // Try dash/em-dash separator (e.g. "Name – Title at Company")
      const dashMatch = lead.lead_name_position.match(/[–—-]\s*(.+?)(?:\s+at\s+.+)?$/i);
      if (dashMatch) {
        const position = dashMatch[1].trim();
        if (!isGenericRoleLabel(position)) {
          return position;
        }
      }
    }
    // Fall back to functional_role if it's not a generic label
    if (lead.functional_role && !isGenericRoleLabel(lead.functional_role)) {
      return lead.functional_role;
    }
    return null;
  };

  const getPriorityStyles = () => {
    switch (lead.priority) {
      case 'Strong':
        return 'bg-priority-strong/10 text-priority-strong border-priority-strong/20';
      case 'Medium':
        return 'bg-priority-medium/10 text-priority-medium border-priority-medium/20';
      case 'Weak':
        return 'bg-priority-weak/10 text-priority-weak border-priority-weak/20';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const getCompanySizeStyles = () => {
    switch (lead.company_size) {
      case 'Small-business':
        return 'bg-company-smb/10 text-company-smb border-company-smb/20';
      case 'Mid-market':
        return 'bg-company-midmarket/10 text-company-midmarket border-company-midmarket/20';
      case 'Enterprise':
        return 'bg-company-enterprise/10 text-company-enterprise border-company-enterprise/20';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const getSourceBadge = () => {
    switch (lead.source) {
      case 'trustradius':
        return (
          <Badge variant="outline" className="text-xs bg-[#00A0DC]/10 text-[#00A0DC] border-[#00A0DC]/20">
            <svg className="h-3 w-3 mr-1" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
            </svg>
            TrustRadius
          </Badge>
        );
      case 'g2':
        return (
          <Badge variant="outline" className="text-xs bg-[#FF492C]/10 text-[#FF492C] border-[#FF492C]/20">
            <svg className="h-3 w-3 mr-1" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="12" r="10"/>
            </svg>
            G2
          </Badge>
        );
      case 'sidekick':
        return (
          <Badge variant="outline" className="text-xs">
            <MessageSquare className="h-3 w-3 mr-1" />
            Reviews
          </Badge>
        );
      case 'gong':
        return (
          <Badge variant="outline" className="text-xs border-source-gong/20 text-source-gong bg-source-gong/10">
            <Headphones className="h-3 w-3 mr-1" />
            Gong
          </Badge>
        );
      case 'both':
        return (
          <div className="flex items-center gap-1">
            <Badge variant="outline" className="text-xs">
              <MessageSquare className="h-3 w-3 mr-1" />
              Reviews
            </Badge>
            <Badge variant="outline" className="text-xs border-source-gong/20 text-source-gong bg-source-gong/10">
              <Headphones className="h-3 w-3 mr-1" />
              Gong
            </Badge>
          </div>
        );
    }
  };

  const openExternalLink = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Card className={cn(
      "group relative overflow-hidden transition-all duration-200 hover:shadow-card-hover",
      compact && "min-w-[320px] max-w-[360px]",
      isNew && "ring-2 ring-primary/30"
    )}>
      {isNew && (
        <div className="absolute top-2 right-2 z-10">
          <Badge className="bg-primary text-primary-foreground text-xs gap-1">
            <Sparkles className="h-3 w-3" />
            New
          </Badge>
        </div>
      )}
      <CardHeader className="pb-3">
        <div className="flex items-start gap-3">
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarFallback className="bg-secondary text-secondary-foreground text-sm font-medium">
              {getInitials()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-semibold text-sm text-foreground">
                        {getDisplayName()}
                      </h3>
                      {isDiamondLead(lead) && (
                        <span className="text-sm shrink-0" title="Diamond Lead">💎</span>
                      )}
                      {(lead as any).is_reference_candidate && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 rounded-sm bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-medium leading-none">
                          Ref
                        </Badge>
                      )}
                      {lead.is_anonymous && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 rounded-sm border-dashed text-muted-foreground font-medium leading-none">
                          Anon
                        </Badge>
                      )}
                      {lead.email && (
                        <HoverCard openDelay={200} closeDelay={100}>
                          <HoverCardTrigger asChild>
                            <Mail className="h-3.5 w-3.5 text-muted-foreground cursor-pointer hover:text-foreground transition-colors shrink-0" />
                          </HoverCardTrigger>
                          <HoverCardContent side="top" className="w-auto px-3 py-2">
                            <a href={`mailto:${lead.email}`} className="text-sm text-primary hover:underline">
                              {lead.email}
                            </a>
                          </HoverCardContent>
                        </HoverCard>
                      )}
                      {/* LinkedIn link from lead record or any nomination */}
                      {(() => {
                        const linkedinUrl = lead.linkedin_url || nominations.find((n) => n.linkedin_url)?.linkedin_url;
                        if (!linkedinUrl) return null;
                        return (
                          <a
                            href={linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0"
                          >
                            <svg className="h-3.5 w-3.5 text-muted-foreground hover:text-[#0A66C2] transition-colors" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
                            </svg>
                          </a>
                        );
                      })()}
                  </div>
                {getPosition() && (
                  <p className="text-xs text-muted-foreground">
                    {getPosition()}
                  </p>
                )}
                {lead.company && !isCompanySizeLabel(lead.company) && (
                  <p className="text-xs text-muted-foreground font-medium">
                    {lead.company}
                  </p>
                )}
              </div>
              {lead.company_size && (
                <Badge variant="outline" className={cn("shrink-0 text-xs", getCompanySizeStyles())}>
                  {lead.company_size}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Metadata Row */}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {lead.priority && (
            <Badge variant="outline" className={cn("text-xs", getPriorityStyles())}>
              {lead.priority}
            </Badge>
          )}
          {lead.seniority && (
            lead.seniority === 'Not specified' && lead.source === 'g2' ? (
              <TooltipProvider>
                <Tooltip delayDuration={300}>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="text-xs cursor-help border-dashed">
                      {lead.seniority}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <p className="text-xs">G2 data did not include job titles for seniority classification. This will update once we have title information.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Badge variant="outline" className="text-xs">
                {lead.seniority}
              </Badge>
            )
          )}
          {(() => {
            const industryGroup = getIndustryGroup(lead);
            if (!industryGroup) return null;
            return (
              <Badge variant="outline" className="text-xs bg-secondary/40 text-secondary-foreground border-secondary">
                {industryGroup}
              </Badge>
            );
          })()}
          {getSourceBadge()}
          {lead.video_worthy && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Video className="h-4 w-4 text-source-gong cursor-help" />
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs">Strong candidate for video testimonial</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Story Angle — hidden for white-label/full-quote cards */}
        {!showFullQuote && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Story Angle
            </p>
            <p className="text-sm text-foreground">
              {stripHtml(lead.potential_story_angle || '').replace(/\s+/g, ' ').trim()}
            </p>
          </div>
        )}



        {/* Verbatim Quote */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {showFullQuote ? 'Copy-Ready Quote' : 'Verbatim Quote'}
            </p>
            {showFullQuote && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[10px] gap-1 text-muted-foreground hover:text-foreground"
                onClick={handleCopyQuote}
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            )}
          </div>
          {showFullQuote && (() => {
            const role = (lead.functional_role && !isGenericRoleLabel(lead.functional_role))
              ? lead.functional_role
              : (getPosition() || 'Strategist');
            const context = lead.inferred_industry
              ?? inferIndustry(lead.company, lead.primary_use_case);
            return (
              <div className="flex items-start gap-2 pb-1">
                <Avatar className="h-7 w-7 shrink-0">
                  <AvatarFallback className="bg-secondary text-secondary-foreground text-[10px] font-medium">
                    VU
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 leading-tight">
                  <p className="text-xs font-semibold text-foreground">Verified User</p>
                  <p className="text-[11px] text-muted-foreground break-words">
                    {role}{context ? ` at ${context}` : ''}
                  </p>
                </div>
              </div>
            );
          })()}
          {(() => {
            const webNom = nominations.find((n) => n.nomination_type === 'Website Quote');
            const isCurated = !!webNom?.curated_quote;
            const displayQuote = isCurated ? webNom.curated_quote! : lead.verbatim_quote;

            // Curated quote: show full text, hover for original
            if (isCurated) {
              return (
                <TooltipProvider>
                  <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                      <p className="text-sm text-muted-foreground italic cursor-help">
                        {renderQuoteWithHighlight(displayQuote)}
                      </p>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-md p-4 max-h-64 overflow-y-auto">
                      <p className="text-sm italic">{renderQuoteWithHighlight(lead.verbatim_quote)}</p>
                      <p className="text-[10px] text-muted-foreground mt-2 pt-2 border-t border-border">
                        ↑ Full original quote
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            }

            // Full quote mode (e.g. White-label review): show the verbatim text,
            // tidied and length-trimmed with an ellipsis when necessary.
            if (showFullQuote) {
              return (
                <p className="text-sm text-muted-foreground italic">
                  {renderQuoteWithHighlight(formatVerbatimQuote(displayQuote))}
                </p>
              );
            }

            // Regular: truncate long quotes
            if (displayQuote.length > 180) {
              return (
                <TooltipProvider>
                  <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                      <p className="text-sm text-muted-foreground italic cursor-help line-clamp-2">
                        "{displayQuote.slice(0, 160).trimEnd()}…"
                      </p>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-md p-4 max-h-64 overflow-y-auto">
                      <p className="text-sm italic">{renderQuoteWithHighlight(lead.verbatim_quote)}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            }

            return (
              <p className="text-sm text-muted-foreground italic">
                {renderQuoteWithHighlight(displayQuote)}
              </p>
            );
          })()}
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5">
          {lead.primary_use_case && (
            <Badge variant="secondary" className="text-xs">
              {lead.primary_use_case}
            </Badge>
          )}
          {lead.primary_marketing_tag && (
            <Badge variant="secondary" className="text-xs">
              {lead.primary_marketing_tag}
            </Badge>
          )}
          {categories
            .filter((category) => category !== lead.primary_use_case && category !== lead.primary_marketing_tag)
            .map((category) => (
              <Badge 
                key={category} 
                variant="outline" 
                className={cn("text-xs", getCategoryStyle(category))}
              >
                {category}
              </Badge>
            ))}
        </div>

        {/* Nominations */}
        {onToggleNomination && (
          <NominationPopover
            leadId={lead.id}
            nominations={nominations}
            onToggle={onToggleNomination}
            onUpdateWebsiteQuoteStatus={onUpdateWebsiteQuoteStatus}
            onUpdateCuratedQuote={onUpdateCuratedQuote}
            onUpdateLinkedinUrl={onUpdateLinkedinUrl}
            isAdmin={isAdmin}
          />
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-2">
          {lead.review_link && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 justify-center"
                onClick={() => openExternalLink(lead.review_link!)}
              >
                <FileText className="mr-2 h-4 w-4" />
                View Review
                <ExternalLink className="ml-auto h-3 w-3" />
              </Button>
              {lead.review_is_private && (
                <Badge variant="outline" className="text-[10px] px-2 py-0.5 h-5 border-dashed text-muted-foreground shrink-0">
                  Private
                </Badge>
              )}
            </div>
          )}
          {lead.gong_link && (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center border-source-gong/30 text-source-gong hover:bg-source-gong/10"
              onClick={() => openExternalLink(lead.gong_link!)}
            >
              <Headphones className="mr-2 h-4 w-4" />
              Gong Call
              <ExternalLink className="ml-auto h-3 w-3" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
