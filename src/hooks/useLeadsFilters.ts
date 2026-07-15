import { useState, useMemo } from 'react';
import type { Lead, LeadFilters, CompanySize, Seniority, Priority, Geo } from '@/types/leads';
import { GEO_OPTIONS } from '@/types/leads';
import { getLeadCategories, USE_CASE_CATEGORIES } from '@/lib/useCaseMapping';
import { getIndustryGroup } from '@/lib/industryGroups';
import { isNewThisWeek, mentionsIntegration } from '@/types/leads';

function readInitialFilters(): LeadFilters {
  const base: LeadFilters = {
    search: '',
    source: 'all',
    sources: [],
    useCategories: [],
    primaryUseCases: [],
    companySizes: [],
    seniorities: [],
    priorities: ['Strong', 'Medium'],
    functionalRoles: [],
    geos: [],
    industries: [],
    thisWeekOnly: false,
    integrationsOnly: false,
  };
  if (typeof window === 'undefined') return base;
  const p = new URLSearchParams(window.location.search);
  const seniority = p.get('seniority');
  if (seniority) base.seniorities = [seniority as Seniority];
  const companySize = p.get('companySize');
  if (companySize) base.companySizes = [companySize as CompanySize];
  const useCase = p.get('useCase');
  if (useCase) base.primaryUseCases = [useCase];
  const geo = p.get('geo');
  if (geo && GEO_OPTIONS.includes(geo as Geo)) base.geos = [geo as Geo];
  // Allow URL filters to override default Weak-hidden when explicitly drilling in
  if (seniority || companySize || useCase || geo) {
    base.priorities = ['Strong', 'Medium', 'Weak'];
  }
  return base;
}

/**
 * Reusable predicate that applies the user-controlled filter toggles
 * (search, source, category, company size, seniority, geo, priority, role,
 * this-week, integrations) to a single lead. Does NOT apply gallery routing
 * exclusions — callers decide which pool of leads to run it against.
 */
export function leadMatchesFilters(lead: Lead, filters: LeadFilters): boolean {
  // Search filter
  if (filters.search) {
    const searchLower = filters.search.toLowerCase();
    const searchableText = [
      lead.lead_name_position,
      lead.first_name,
      lead.last_name,
      lead.company,
      lead.verbatim_quote,
      lead.potential_story_angle,
      lead.primary_use_case,
    ].filter(Boolean).join(' ').toLowerCase();

    if (!searchableText.includes(searchLower)) {
      return false;
    }
  }

  // Source filter
  if (filters.source !== 'all') {
    if (filters.source === 'sidekick' && lead.source !== 'sidekick' && lead.source !== 'both') {
      return false;
    }
    if (filters.source === 'gong' && lead.source !== 'gong' && lead.source !== 'both') {
      return false;
    }
  }

  // Sources filter (TrustRadius, G2, etc.)
  if (filters.sources.length > 0) {
    if (!filters.sources.includes(lead.source)) {
      return false;
    }
  }

  // Use case category filter (marketing themes)
  if (filters.useCategories.length > 0) {
    const leadCategories = getLeadCategories(lead);
    const hasMatchingCategory = filters.useCategories.some(cat => leadCategories.includes(cat));
    if (!hasMatchingCategory) {
      return false;
    }
  }

  // Primary use case filter (from database)
  if (filters.primaryUseCases.length > 0) {
    if (!lead.primary_use_case || !filters.primaryUseCases.includes(lead.primary_use_case)) {
      return false;
    }
  }

  // Company size filter
  if (filters.companySizes.length > 0 && lead.company_size) {
    if (!filters.companySizes.includes(lead.company_size as CompanySize)) {
      return false;
    }
  } else if (filters.companySizes.length > 0 && !lead.company_size) {
    return false;
  }

  // Seniority filter
  if (filters.seniorities.length > 0 && lead.seniority) {
    if (!filters.seniorities.includes(lead.seniority as Seniority)) {
      return false;
    }
  } else if (filters.seniorities.length > 0 && !lead.seniority) {
    return false;
  }

  // Geo filter
  if (filters.geos.length > 0) {
    const geo = lead.geo || 'Unknown';
    if (!filters.geos.includes(geo as Geo)) return false;
  }

  // Industry filter
  if (filters.industries.length > 0) {
    const group = getIndustryGroup(lead);
    if (!group || !filters.industries.includes(group)) return false;
  }



  // Priority filter - include leads without priority (unenriched) so they're visible
  if (filters.priorities.length > 0 && lead.priority) {
    if (!filters.priorities.includes(lead.priority as Priority)) {
      return false;
    }
  }
  // Note: leads without priority are shown so new imports remain visible until enriched

  // Functional role filter
  if (filters.functionalRoles && filters.functionalRoles.length > 0) {
    if (!lead.functional_role) return false;
    const roleLower = lead.functional_role.toLowerCase();
    const matches = filters.functionalRoles.some(r => roleLower.includes(r.toLowerCase()));
    if (!matches) return false;
  }

  // This week filter
  if (filters.thisWeekOnly) {
    if (!isNewThisWeek(lead)) {
      return false;
    }
  }

  // Integrations filter
  if (filters.integrationsOnly) {
    if (!mentionsIntegration(lead)) {
      return false;
    }
  }

  return true;
}

export function useLeadsFilters(leads: Lead[]) {
  const [filters, setFilters] = useState<LeadFilters>(readInitialFilters);

  const filteredLeads = useMemo(() => {
    return leads.filter(lead => {
      // Hide G2 leads missing company name (awaiting enrichment)
      if (lead.source === 'g2' && (!lead.company || lead.company.trim() === '')) {
        return false;
      }

      // Route to White-label tab: explicitly white-labeled, private reviews, or anonymous-but-named leads
      const hasKnownName = !!(lead.lead_name_position?.trim() || lead.first_name?.trim());
      if (lead.is_whitelabeled || lead.review_is_private || (lead.is_anonymous && hasKnownName)) {
        return false;
      }

      // Hide leads with no meaningful quote or placeholder quotes
      const quote = lead.verbatim_quote?.trim() ?? '';
      const quoteLower = quote.toLowerCase();
      if (!quote || quoteLower === 'no quote provided' || quote.length < 50 || quoteLower.startsWith('review pending enrichment')) {
        return false;
      }

      // Hide leads that have company_size but no company name (anonymous/incomplete data)
      if ((!lead.company || lead.company.trim() === '') && lead.company_size) {
        return false;
      }

      return leadMatchesFilters(lead, filters);
    });
  }, [leads, filters]);

  const updateFilter = <K extends keyof LeadFilters>(key: K, value: LeadFilters[K]) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      source: 'all',
      sources: [],
      useCategories: [],
      primaryUseCases: [],
      companySizes: [],
      seniorities: [],
      priorities: ['Strong', 'Medium'],
      functionalRoles: [],
      geos: [],
      industries: [],
      thisWeekOnly: false,
      integrationsOnly: false,
    });
  };

  const availableCategories = Object.keys(USE_CASE_CATEGORIES);
  
  // Get unique primary use cases from the data
  const availablePrimaryUseCases = useMemo(() => {
    const useCases = new Set<string>();
    leads.forEach(lead => {
      if (lead.primary_use_case) {
        useCases.add(lead.primary_use_case);
      }
    });
    return Array.from(useCases).sort();
  }, [leads]);

  return {
    filters,
    filteredLeads,
    updateFilter,
    clearFilters,
    availableCategories,
    availablePrimaryUseCases,
  };
}
