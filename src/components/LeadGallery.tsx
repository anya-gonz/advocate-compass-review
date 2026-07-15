import { useMemo } from 'react';
import { LeadCard } from './LeadCard';
import { Skeleton } from '@/components/ui/skeleton';
import { SearchX } from 'lucide-react';
import type { Lead } from '@/types/leads';
import { isLikelyNonEnglish } from '@/types/leads';
import type { LeadNomination, NominationType, WebsiteQuoteStatus } from '@/types/nominations';

interface LeadGalleryProps {
  leads: Lead[];
  isLoading?: boolean;
  showFullQuote?: boolean;
  nominations?: LeadNomination[];
  isAdmin?: boolean;
  onToggleNomination?: (leadId: string, type: NominationType) => void;
  onUpdateWebsiteQuoteStatus?: (nominationId: string, status: WebsiteQuoteStatus) => void;
  onUpdateCuratedQuote?: (nominationId: string, curatedQuote: string | null) => void;
  onUpdateLinkedinUrl?: (nominationId: string, linkedinUrl: string | null) => void;
}

export function LeadGallery({ leads, isLoading, showFullQuote = false, nominations = [], isAdmin = false, onToggleNomination, onUpdateWebsiteQuoteStatus, onUpdateCuratedQuote, onUpdateLinkedinUrl }: LeadGalleryProps) {
  // Sort: English leads first, non-English at the bottom
  const sortedLeads = useMemo(() => {
    return [...leads].sort((a, b) => {
      const aIsNonEnglish = isLikelyNonEnglish(a.verbatim_quote);
      const bIsNonEnglish = isLikelyNonEnglish(b.verbatim_quote);
      if (aIsNonEnglish === bIsNonEnglish) return 0;
      return aIsNonEnglish ? 1 : -1;
    });
  }, [leads]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border bg-card p-4 space-y-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (leads.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted mb-4">
          <SearchX className="h-8 w-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold text-lg text-foreground mb-1">No leads found</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          Try adjusting your filters or search query to find matching advocacy leads.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {sortedLeads.map((lead) => (
        <LeadCard
          key={lead.id}
          lead={lead}
          showFullQuote={showFullQuote}
          nominations={nominations.filter((n) => n.lead_id === lead.id)}
          isAdmin={isAdmin}
          onToggleNomination={onToggleNomination}
          onUpdateWebsiteQuoteStatus={onUpdateWebsiteQuoteStatus}
          onUpdateCuratedQuote={onUpdateCuratedQuote}
          onUpdateLinkedinUrl={onUpdateLinkedinUrl}
        />
      ))}
    </div>
  );
}
