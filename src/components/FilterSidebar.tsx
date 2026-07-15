import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Search, X, Filter, ChevronDown, Circle, Sparkles, Info } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { LeadFilters, CompanySize, Seniority, Priority, Source, FunctionalRoleFilter } from '@/types/leads';
import { FUNCTIONAL_ROLE_FILTERS } from '@/types/leads';
import { INDUSTRY_GROUPS } from '@/lib/industryGroups';
import { cn } from '@/lib/utils';

const USE_CASE_DESCRIPTIONS: Record<string, string> = {
  'AI': 'AI-powered features, copilots, agents, or AI-assisted workflows.',
  'Product & Design': 'Prototyping, wireframing, UX/UI design, product discovery, and strategy.',
  'Workshops & Facilitation': 'Workshops, facilitation sessions, training, and retrospectives.',
};

const MARKETING_THEME_DESCRIPTIONS: Record<string, string> = {
  'TTV Compression': 'Leads describing how they got value faster — shorter onboarding, quicker results, "used to take X, now takes Y" narratives.',
  'Measured ROI': 'Leads citing specific metrics, percentages, or quantified outcomes — cost savings, time saved, revenue impact.',
  'Competitor Displacement': 'Leads describing switching from competitors like Lucidchart, Mural, FigJam, or Whimsical to Miro.',
  'Integrations': 'Leads mentioning using Miro with specific tools like Jira, Figma, Confluence, Slack, Microsoft Teams, etc.',
  'Sidekicks': 'Leads mentioning Miro Sidekicks — AI-powered assistants for summarization, content generation, and intelligent board interactions.',
  'Flows': 'Leads mentioning Miro Flows — visual, multi-step AI workflows on the canvas that turn processes like brainstorming into repeatable, shareable templates.',
};

interface FilterSidebarProps {
  filters: LeadFilters;
  availableCategories: string[];
  availablePrimaryUseCases: string[];
  onFilterChange: <K extends keyof LeadFilters>(key: K, value: LeadFilters[K]) => void;
  onClearFilters: () => void;
  lastSyncedAt: string | null;
  leadsAddedSinceSync: number;
  embedded?: boolean;
  hideThisWeek?: boolean;
}

const USE_CASE_COLORS: Record<string, string> = {
  'Team Collaboration': 'bg-blue-500',
  'Brainstorming & Ideation': 'bg-amber-500',
  'Project & Sprint Planning': 'bg-green-500',
  'Diagramming & Visualization': 'bg-cyan-500',
  'Business & Product Acceleration': 'bg-orange-500',
  'Product & Design': 'bg-pink-500',
  'Prototyping & Wireframing': 'bg-rose-500',
  'Workshops & Facilitation': 'bg-purple-500',
  'AI': 'bg-emerald-500',
};

export function FilterSidebar({
  filters,
  availableCategories,
  availablePrimaryUseCases,
  onFilterChange,
  onClearFilters,
  lastSyncedAt,
  leadsAddedSinceSync,
  embedded = false,
  hideThisWeek = false,
}: FilterSidebarProps) {
  const [useCaseOpen, setUseCaseOpen] = useState(true);
  
  const companySizes: CompanySize[] = ['Enterprise', 'Mid-market', 'Small-business'];
  const seniorities: Seniority[] = ['Senior/Decision-Adjacent', 'Individual Contributor'];
  const priorities: Priority[] = ['Strong', 'Medium', 'Weak'];

  const toggleArrayFilter = <T extends string>(
    key: 'useCategories' | 'primaryUseCases' | 'companySizes' | 'seniorities' | 'priorities' | 'sources' | 'functionalRoles' | 'industries',
    value: T,
    currentValues: T[]
  ) => {
    const newValues = currentValues.includes(value)
      ? currentValues.filter(v => v !== value)
      : [...currentValues, value];
    onFilterChange(key, newValues as any);
  };

  const hasActiveFilters = 
    filters.search !== '' ||
    filters.source !== 'all' ||
    filters.sources.length > 0 ||
    filters.useCategories.length > 0 ||
    filters.primaryUseCases.length > 0 ||
    filters.companySizes.length > 0 ||
    filters.seniorities.length > 0 ||
    filters.priorities.length !== 2 ||
    filters.functionalRoles.length > 0 ||
    filters.industries.length > 0 ||
    filters.thisWeekOnly;

  const getUseCaseColor = (useCase: string) => {
    return USE_CASE_COLORS[useCase] || 'bg-gray-500';
  };

  const Wrapper = embedded ? 'div' : 'aside';
  const wrapperClassName = embedded ? '' : 'w-72 shrink-0 border-r border-border bg-sidebar overflow-y-auto';

  return (
    <Wrapper className={wrapperClassName}>
      <div className="p-4 space-y-6">
        {/* Header with Sync Info */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium text-sm">Filters</span>
          </div>
          <div className="text-xs text-muted-foreground space-y-0.5">
            {lastSyncedAt && (
              <p>Last synced: {formatDistanceToNow(new Date(lastSyncedAt), { addSuffix: true })}</p>
            )}
            {leadsAddedSinceSync > 0 && (
              <p className="text-primary font-medium">+{leadsAddedSinceSync} new since last sync</p>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="space-y-2">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Search
          </Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search leads..."
              value={filters.search}
              onChange={(e) => onFilterChange('search', e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {/* This Week Filter */}
        {!hideThisWeek && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <Label htmlFor="this-week" className="text-sm font-medium cursor-pointer">
                  This Week's Leads
                </Label>
              </div>
              <Switch
                id="this-week"
                checked={filters.thisWeekOnly}
                onCheckedChange={(checked) => onFilterChange('thisWeekOnly', checked)}
              />
            </div>
            <p className="text-xs text-muted-foreground">Show only leads added this week (Sun–Sat)</p>
          </div>
        )}


        {/* Source Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Source
          </Label>
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="source-trustradius"
                checked={filters.sources.includes('trustradius')}
                onCheckedChange={() => toggleArrayFilter('sources', 'trustradius' as Source, filters.sources as Source[])}
              />
              <Label htmlFor="source-trustradius" className="text-sm font-normal cursor-pointer flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-[#00A0DC]" />
                TrustRadius
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="source-g2"
                checked={filters.sources.includes('g2')}
                onCheckedChange={() => toggleArrayFilter('sources', 'g2' as Source, filters.sources as Source[])}
              />
              <Label htmlFor="source-g2" className="text-sm font-normal cursor-pointer flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-[#FF492C]" />
                G2
              </Label>
            </div>
          </div>
        </div>

        {/* Primary Use Case Filter - Dropdown Style */}
        <Collapsible open={useCaseOpen} onOpenChange={setUseCaseOpen}>
          <CollapsibleTrigger className="flex items-center justify-between w-full group">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider cursor-pointer">
              Use Case
            </Label>
            <ChevronDown className={cn(
              "h-4 w-4 text-muted-foreground transition-transform duration-200",
              useCaseOpen && "rotate-180"
            )} />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              <TooltipProvider delayDuration={300}>
              {availablePrimaryUseCases.map((useCase) => {
                const description = USE_CASE_DESCRIPTIONS[useCase];
                return (
                  <div 
                    key={useCase} 
                    className={cn(
                      "flex items-center space-x-2 p-2 rounded-md cursor-pointer transition-colors",
                      filters.primaryUseCases.includes(useCase) 
                        ? "bg-primary/10 border border-primary/20" 
                        : "hover:bg-muted"
                    )}
                    onClick={() => toggleArrayFilter('primaryUseCases', useCase, filters.primaryUseCases)}
                  >
                    <Circle className={cn("h-3 w-3 fill-current", getUseCaseColor(useCase))} />
                    <span className="text-sm font-normal flex-1">{useCase}</span>
                    {description && (
                      <Tooltip>
                        <TooltipTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Info className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground shrink-0" />
                        </TooltipTrigger>
                        <TooltipContent side="right" className="max-w-[240px] text-xs">
                          {description}
                        </TooltipContent>
                      </Tooltip>
                    )}
                    {filters.primaryUseCases.includes(useCase) && (
                      <div className="h-2 w-2 rounded-full bg-primary" />
                    )}
                  </div>
                );
              })}
              </TooltipProvider>
              {availablePrimaryUseCases.length === 0 && (
                <p className="text-xs text-muted-foreground italic">No use cases available</p>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Marketing Theme Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Marketing Theme
          </Label>
          <div className="space-y-2">
            <TooltipProvider delayDuration={300}>
            {availableCategories.map((category) => {
              const description = MARKETING_THEME_DESCRIPTIONS[category];
              return (
                <div key={category} className="flex items-center space-x-2">
                  <Checkbox
                    id={`category-${category}`}
                    checked={filters.useCategories.includes(category)}
                    onCheckedChange={() => toggleArrayFilter('useCategories', category, filters.useCategories)}
                  />
                  <Label htmlFor={`category-${category}`} className="text-sm font-normal cursor-pointer flex-1">
                    {category}
                  </Label>
                  {description && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Info className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground shrink-0" />
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-[240px] text-xs">
                        {description}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              );
            })}
            </TooltipProvider>
          </div>
        </div>

        {/* Company Size Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Company Size
          </Label>
          <div className="space-y-2">
            {companySizes.map((size) => (
              <div key={size} className="flex items-center space-x-2">
                <Checkbox
                  id={`company-${size}`}
                  checked={filters.companySizes.includes(size)}
                  onCheckedChange={() => toggleArrayFilter('companySizes', size, filters.companySizes)}
                />
                <Label htmlFor={`company-${size}`} className="text-sm font-normal cursor-pointer">
                  {size}
                </Label>
              </div>
            ))}
          </div>
        </div>

        {/* Seniority Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Seniority
          </Label>
          <div className="space-y-2">
            {seniorities.map((seniority) => (
              <div key={seniority} className="flex items-center space-x-2">
                <Checkbox
                  id={`seniority-${seniority}`}
                  checked={filters.seniorities.includes(seniority)}
                  onCheckedChange={() => toggleArrayFilter('seniorities', seniority, filters.seniorities)}
                />
                <Label htmlFor={`seniority-${seniority}`} className="text-sm font-normal cursor-pointer">
                  {seniority}
                </Label>
              </div>
            ))}
          </div>
        </div>

        {/* Functional Role Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Functional Role
          </Label>
          <div className="space-y-2">
            {FUNCTIONAL_ROLE_FILTERS.map((role) => (
              <div key={role} className="flex items-center space-x-2">
                <Checkbox
                  id={`role-${role}`}
                  checked={filters.functionalRoles.includes(role)}
                  onCheckedChange={() => toggleArrayFilter('functionalRoles', role, filters.functionalRoles as FunctionalRoleFilter[])}
                />
                <Label htmlFor={`role-${role}`} className="text-sm font-normal cursor-pointer">
                  {role}
                </Label>
              </div>
            ))}
          </div>
        </div>

        {/* Industry Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Industry
          </Label>
          <div className="space-y-2">
            {INDUSTRY_GROUPS.map((industry) => (
              <div key={industry} className="flex items-center space-x-2">
                <Checkbox
                  id={`industry-${industry}`}
                  checked={filters.industries.includes(industry)}
                  onCheckedChange={() => toggleArrayFilter('industries', industry, filters.industries)}
                />
                <Label htmlFor={`industry-${industry}`} className="text-sm font-normal cursor-pointer">
                  {industry}
                </Label>
              </div>
            ))}
          </div>
        </div>


        {/* Priority Filter */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Priority
          </Label>
          <div className="space-y-2">
            {priorities.map((priority) => (
              <div key={priority} className="flex items-center space-x-2">
                <Checkbox
                  id={`priority-${priority}`}
                  checked={filters.priorities.includes(priority)}
                  onCheckedChange={() => toggleArrayFilter('priorities', priority, filters.priorities)}
                />
                <Label htmlFor={`priority-${priority}`} className="text-sm font-normal cursor-pointer">
                  {priority}
                </Label>
              </div>
            ))}
          </div>
        </div>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <Button
            variant="outline"
            size="sm"
            onClick={onClearFilters}
            className="w-full"
          >
            <X className="mr-2 h-4 w-4" />
            Clear Filters
          </Button>
        )}
      </div>
    </Wrapper>
  );
}