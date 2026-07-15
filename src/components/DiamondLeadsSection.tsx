import { useState } from 'react';
import { ChevronDown, Diamond, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LeadCard } from './LeadCard';
import type { Lead } from '@/types/leads';
import type { LeadNomination, NominationType, WebsiteQuoteStatus } from '@/types/nominations';
import { isDiamondLead, getDiamondScore, hasMetrics, hasStrategicKeywords } from '@/types/leads';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface DiamondLeadsSectionProps {
  leads: Lead[];
  nominations?: LeadNomination[];
  isAdmin?: boolean;
  onToggleNomination?: (leadId: string, type: NominationType) => void;
  onUpdateWebsiteQuoteStatus?: (nominationId: string, status: WebsiteQuoteStatus) => void;
  onUpdateCuratedQuote?: (nominationId: string, curatedQuote: string | null) => void;
  onUpdateLinkedinUrl?: (nominationId: string, linkedinUrl: string | null) => void;
}

export function DiamondLeadsSection({ leads, nominations = [], isAdmin = false, onToggleNomination, onUpdateWebsiteQuoteStatus, onUpdateCuratedQuote, onUpdateLinkedinUrl }: DiamondLeadsSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  
  const diamondLeads = leads.filter(isDiamondLead);
  
  const sortedDiamondLeads = [...diamondLeads].sort((a, b) => {
    // Primary sort: best diamond score first
    const scoreDiff = getDiamondScore(b) - getDiamondScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    // Tiebreaker: newest first
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  
  const metricsCount = diamondLeads.filter(hasMetrics).length;

  if (diamondLeads.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 overflow-hidden">
      <Button
        variant="ghost"
        className="w-full flex items-center justify-between px-6 py-4 h-auto hover:bg-primary/10 rounded-none"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Diamond className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-foreground">Diamond Leads</span>
          <Badge className="bg-primary text-primary-foreground">
            {diamondLeads.length}
          </Badge>
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button 
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded hover:bg-primary/10 transition-colors"
                >
                  <Info className="h-4 w-4 text-muted-foreground hover:text-foreground transition-colors cursor-help" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="max-w-sm p-3">
                <p className="text-sm leading-relaxed">
                   High-impact advocacy candidates — senior decision-makers with Strong priority, Enterprise accounts with meaningful content signals (metrics, AI, competitor wins, ROI, prototyping), or leads with standout quotes featuring stats, growth, and strategic themes.
                 </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <ChevronDown 
          className={cn(
            "h-5 w-5 text-muted-foreground transition-transform duration-200",
            isExpanded && "rotate-180"
          )} 
        />
      </Button>
      
      {isExpanded && (
        <div className="px-6 pb-6">
          {metricsCount > 0 && (
            <p className="text-xs text-muted-foreground mb-3">
              📊 {metricsCount} lead{metricsCount !== 1 ? 's' : ''} with quantifiable metrics shown first
            </p>
          )}
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
            {sortedDiamondLeads.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                compact
                nominations={nominations.filter((n) => n.lead_id === lead.id)}
                isAdmin={isAdmin}
                onToggleNomination={onToggleNomination}
                onUpdateWebsiteQuoteStatus={onUpdateWebsiteQuoteStatus}
                onUpdateCuratedQuote={onUpdateCuratedQuote}
                onUpdateLinkedinUrl={onUpdateLinkedinUrl}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
