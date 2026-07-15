import { useRef, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AuthGuard } from '@/components/AuthGuard';
import { PortalHeader } from '@/components/PortalHeader';
import { FilterSidebar } from '@/components/FilterSidebar';

import { DiamondLeadsSection } from '@/components/DiamondLeadsSection';
import { LeadGallery } from '@/components/LeadGallery';
import { useLeadsFilters, leadMatchesFilters } from '@/hooks/useLeadsFilters';
import { useNominations } from '@/hooks/useNominations';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { Filter, Globe, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Lead } from '@/types/leads';
import type { NominationType, WebsiteQuoteStatus } from '@/types/nominations';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { getWebsiteQuoteScore } from '@/lib/websiteQuoteScoring';
import { isSubstantiveQuote } from '@/lib/customerStoryRubric';

function DashboardContent() {
  const queryClient = useQueryClient();
  const { isAdmin } = useUserRole();
  const [sidebarTab, setSidebarTab] = useState<'filters' | 'website' | 'whitelabel'>('filters');
  
  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['leads'],
    queryFn: async () => {
      // Fetch all leads (default limit is 1000, we need all)
      const allLeads: Lead[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('leads')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allLeads.push(...(data as Lead[]));
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return allLeads;
    },
  });

  const {
    nominations,
    toggleNomination,
    updateWebsiteQuoteStatus,
    updateCuratedQuote,
    updateLinkedinUrl,
    getNominatedLeadIds,
  } = useNominations();

  const {
    filters,
    filteredLeads,
    updateFilter,
    clearFilters,
    availableCategories,
    availablePrimaryUseCases,
  } = useLeadsFilters(leads);

  const {
    filters: whitelabelFilters,
    updateFilter: updateWhitelabelFilter,
    clearFilters: clearWhitelabelFilters,
  } = useLeadsFilters(leads);

  // A lead "has review text" when there's a real verbatim quote (not empty / placeholder)
  const hasReviewText = (l: Lead) => {
    const q = (l.verbatim_quote ?? '').trim();
    return q.length >= 40 && !/pending enrichment/i.test(q);
  };

  // A reviewer identity is only "known" when we have a real name — placeholder
  // labels like "Anonymous User – …" or "Verified User, …" do NOT count.
  const hasKnownIdentity = (l: Lead) => {
    const name = (l.first_name?.trim() || l.lead_name_position?.trim() || '');
    if (!name) return false;
    return !/^(anonymous|verified user)\b/i.test(name);
  };

  // White-label cards must be flagged/anonymous/private AND have a known reviewer.
  // If we don't know who said it, it never surfaces in the white-label section.
  const isWhitelabelLead = (l: Lead) => {
    return (l.is_whitelabeled || l.review_is_private || l.is_anonymous) && hasKnownIdentity(l);
  };


  // White-label leads that have a usable, substantive review quote (shown as
  // cards). We drop generic, say-nothing praise ("love Miro, easy to use") so
  // only quotes with real substance surface. Respects active filter toggles.
  const whitelabelLeads = useMemo(
    () =>
      leads.filter(
        (l) =>
          isWhitelabelLead(l) &&
          hasReviewText(l) &&
          isSubstantiveQuote(l) &&
          leadMatchesFilters(l, whitelabelFilters)
      ),
    [leads, whitelabelFilters]
  );

  // White-label leads WITHOUT a usable, substantive quote (empty, placeholder,
  // or generic boring praise) — these go to the backlog (also filtered).
  const whitelabelBacklog = useMemo(
    () =>
      leads.filter(
        (l) =>
          isWhitelabelLead(l) &&
          (!hasReviewText(l) || !isSubstantiveQuote(l)) &&
          leadMatchesFilters(l, whitelabelFilters)
      ),
    [leads, whitelabelFilters]
  );


  // Determine which leads to show based on sidebar tab
  const displayLeads = useMemo(() => {
    if (sidebarTab === 'whitelabel') {
      return whitelabelLeads;
    }
    if (sidebarTab === 'website') {
      const websiteNoms = nominations.filter((n) => n.nomination_type === 'Website Quote');
      const websiteIds = new Set(websiteNoms.map((n) => n.lead_id));
      const statusMap = new Map(websiteNoms.map((n) => [n.lead_id, n.website_quote_status]));
      // Sort by nomination created_at order, resolved items at bottom
      const nomOrder = new Map(websiteNoms.map((n) => [n.lead_id, n.created_at]));
      return leads
        .filter((l) => websiteIds.has(l.id))
        .sort((a, b) => {
          const aStatus = statusMap.get(a.id);
          const bStatus = statusMap.get(b.id);
          const aHasStatus = aStatus === 'approved' || aStatus === 'on_website' || aStatus === 'not_pursuing';
          const bHasStatus = bStatus === 'approved' || bStatus === 'on_website' || bStatus === 'not_pursuing';
          if (aHasStatus !== bHasStatus) return aHasStatus ? 1 : -1;
          // Preserve nomination order (earliest first)
          const aTime = nomOrder.get(a.id) ?? '';
          const bTime = nomOrder.get(b.id) ?? '';
          return aTime > bTime ? -1 : aTime < bTime ? 1 : 0;
        });
    }
    return filteredLeads;
  }, [sidebarTab, filteredLeads, leads, nominations, whitelabelLeads]);

  const handleToggleNomination = (leadId: string, type: NominationType) => {
    const wasActive = nominations.some((n) => n.lead_id === leadId && n.nomination_type === type);
    toggleNomination.mutate(
      { leadId, type },
      {
        onSuccess: async () => {
          if (type === 'White-label') {
            const nextWhitelabeled = !wasActive;
            const { error } = await supabase
              .from('leads')
              .update({ is_whitelabeled: nextWhitelabeled })
              .eq('id', leadId);
            if (error) {
              toast.error('Failed to update white-label flag');
              console.error(error);
            } else {
              queryClient.invalidateQueries({ queryKey: ['leads'] });
              toast.success(nextWhitelabeled ? 'Lead moved to white-label' : 'Removed from white-label');
            }
          }
        },
        onError: (err: any) => {
          toast.error('Failed to update nomination');
          console.error(err);
        },
      }
    );
  };

  const handleUpdateWebsiteQuoteStatus = (nominationId: string, status: WebsiteQuoteStatus) => {
    updateWebsiteQuoteStatus.mutate(
      { nominationId, status },
      {
        onError: (err: any) => {
          toast.error('Failed to update website quote status');
          console.error(err);
        },
      }
    );
  };

  const handleUpdateCuratedQuote = (nominationId: string, curatedQuote: string | null) => {
    updateCuratedQuote.mutate(
      { nominationId, curatedQuote },
      {
        onSuccess: () => {
          toast.success(curatedQuote ? 'Curated quote saved' : 'Curated quote cleared');
        },
        onError: (err: any) => {
          toast.error('Failed to update curated quote');
          console.error(err);
        },
      }
    );
  };

  const handleUpdateLinkedinUrl = (nominationId: string, linkedinUrl: string | null) => {
    updateLinkedinUrl.mutate(
      { nominationId, linkedinUrl },
      {
        onSuccess: () => {
          toast.success(linkedinUrl ? 'LinkedIn URL saved' : 'LinkedIn URL cleared');
        },
        onError: (err: any) => {
          toast.error('Failed to update LinkedIn URL');
          console.error(err);
        },
      }
    );
  };

  // Calculate sync info
  const syncInfo = useMemo(() => {
    if (leads.length === 0) return { lastSyncedAt: null, leadsAddedSinceSync: 0 };
    const syncTimes = leads.map(l => new Date(l.synced_at).getTime());
    const lastSyncTime = Math.max(...syncTimes);
    const lastSyncedAt = new Date(lastSyncTime).toISOString();
    const recentThreshold = lastSyncTime - 60000;
    const leadsAddedSinceSync = leads.filter(l => 
      new Date(l.synced_at).getTime() >= recentThreshold
    ).length;
    return { lastSyncedAt, leadsAddedSinceSync };
  }, [leads]);

  const handleSearchClick = () => {
    setSidebarTab('filters');
    const searchInput = document.querySelector('input[placeholder="Search leads..."]') as HTMLInputElement;
    if (searchInput) {
      searchInput.focus();
      searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSyncComplete = () => {
    queryClient.invalidateQueries({ queryKey: ['leads'] });
  };

  const nonWebNominations = nominations.filter((n) => n.nomination_type !== 'Website Quote');
  const nominatedCount = [...new Set(nonWebNominations.map((n) => n.lead_id))].length;
  const websiteQuoteCount = nominations.filter((n) => n.nomination_type === 'Website Quote').length;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PortalHeader 
        onSearchClick={handleSearchClick} 
        onSyncComplete={handleSyncComplete}
      />
      
      <div className="flex flex-1">
        <aside className="w-72 shrink-0 border-r border-border bg-sidebar overflow-y-auto">
          {/* Tab switcher */}
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-border bg-sidebar">
            {([
              { key: 'filters', icon: Filter, label: 'Filters', count: 0 },
              { key: 'website', icon: Globe, label: 'Web Quotes', count: websiteQuoteCount },
              { key: 'whitelabel', icon: Lock, label: 'White-label', count: whitelabelLeads.length },
            ] as const).map(({ key, icon: Icon, label, count }) => {
              const active = sidebarTab === key;
              return (
                <button
                  key={key}
                  onClick={() => setSidebarTab(key as typeof sidebarTab)}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1 px-1 py-2 rounded-md text-[11px] font-medium transition-all",
                    active
                      ? "bg-primary/15 text-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="leading-none">{label}</span>
                  {count > 0 && (
                    <Badge
                      variant={active ? "default" : "secondary"}
                      className="absolute -top-1 -right-1 text-[9px] h-4 min-w-4 px-1 rounded-full"
                    >
                      {count}
                    </Badge>
                  )}
                </button>
              );
            })}
          </div>

          {sidebarTab === 'filters' ? (
            <FilterSidebar
              filters={filters}
              availableCategories={availableCategories}
              availablePrimaryUseCases={availablePrimaryUseCases}
              onFilterChange={updateFilter}
              onClearFilters={clearFilters}
              lastSyncedAt={syncInfo.lastSyncedAt}
              leadsAddedSinceSync={syncInfo.leadsAddedSinceSync}
              embedded
            />
          ) : sidebarTab === 'whitelabel' ? (
            <div>
              <div className="p-4 space-y-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium text-sm">White-labeled Leads</span>
                  <Badge variant="secondary" className="text-xs">
                    {whitelabelLeads.length}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Reference customers we have full info on but can't share publicly. Hidden from the main gallery and only accessible here for private 1:1 references. Quotes are verbatim, trimmed for length with ellipses.
                </p>
              </div>
              <FilterSidebar
                filters={whitelabelFilters}
                availableCategories={availableCategories}
                availablePrimaryUseCases={availablePrimaryUseCases}
                onFilterChange={updateWhitelabelFilter}
                onClearFilters={clearWhitelabelFilters}
                lastSyncedAt={syncInfo.lastSyncedAt}
                leadsAddedSinceSync={syncInfo.leadsAddedSinceSync}
                embedded
                hideThisWeek
              />
            </div>
          ) : (
            <div className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-sm">Website Quotes</span>
                <Badge variant="secondary" className="text-xs">{websiteQuoteCount}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Leads nominated for the external-facing website quote gallery. Use the 🌐 Website Quote nomination on any lead card to add it here.
              </p>
            </div>
          )}
        </aside>

        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {sidebarTab === 'filters' && (
            <DiamondLeadsSection
              leads={filteredLeads}
              nominations={nominations}
              isAdmin={isAdmin}
              onToggleNomination={handleToggleNomination}
              onUpdateWebsiteQuoteStatus={handleUpdateWebsiteQuoteStatus}
              onUpdateCuratedQuote={handleUpdateCuratedQuote}
              onUpdateLinkedinUrl={handleUpdateLinkedinUrl}
            />
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">
                {sidebarTab === 'website'
                  ? 'Website Quotes'
                  : sidebarTab === 'whitelabel'
                  ? 'White-labelled Leads'
                  : 'Qualified Leads'}
              </h2>
              {sidebarTab === 'whitelabel' && (
                <Badge variant="outline" className="text-[10px] border-dashed text-muted-foreground">
                  Private — not shared publicly
                </Badge>
              )}
            </div>
            {sidebarTab === 'whitelabel' && displayLeads.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-16 px-6 rounded-lg border border-dashed border-border bg-card/50">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary mb-3">
                  <Lock className="h-5 w-5 text-secondary-foreground" />
                </div>
                <p className="text-sm text-muted-foreground max-w-md">
                  No white-labeled leads with review text yet. Flag a lead as white-labeled to keep it private and surface it here.
                </p>
              </div>
            ) : (
              <LeadGallery
                leads={displayLeads}
                isLoading={isLoading}
                showFullQuote={sidebarTab === 'whitelabel'}
                nominations={nominations}
                isAdmin={isAdmin}
                onToggleNomination={handleToggleNomination}
                onUpdateWebsiteQuoteStatus={handleUpdateWebsiteQuoteStatus}
                onUpdateCuratedQuote={handleUpdateCuratedQuote}
                onUpdateLinkedinUrl={handleUpdateLinkedinUrl}
              />
            )}
          </div>

          {/* Backlog (weak/missing white-label quotes) is computed for backend
              use but intentionally not rendered in the visible view. */}

        </main>
      </div>
    </div>
  );
}

export default function Index() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
