import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AuthGuard } from '@/components/AuthGuard';
import { PortalHeader } from '@/components/PortalHeader';
import { useUserRole } from '@/hooks/useUserRole';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RTooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList,
} from 'recharts';
import { Loader2, RefreshCw, Globe2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Lead, Geo } from '@/types/leads';
import { GEO_OPTIONS } from '@/types/leads';

// Distinct, accessible palette tuned against deep navy foreground
const COLORS = [
  'hsl(45 95% 55%)',   // primary yellow
  'hsl(215 70% 50%)',  // blue
  'hsl(160 65% 40%)',  // teal-green
  'hsl(280 60% 55%)',  // purple
  'hsl(15 80% 55%)',   // orange
  'hsl(340 70% 50%)',  // magenta
  'hsl(195 70% 42%)',  // cyan
  'hsl(120 45% 42%)',  // green
];

// Standard seniority hierarchy (top → bottom)
const SENIORITY_ORDER = [
  'C-Level',
  'VP',
  'Director',
  'Senior/Decision-Adjacent',
  'Manager',
  'Senior',
  'Lead',
  'Mid-level',
  'Junior',
  'Individual Contributor',
  'Not specified',
  'Unknown',
];

function tally(leads: Lead[], key: (l: Lead) => string | null | undefined, fallback = 'Unknown') {
  const map = new Map<string, number>();
  for (const l of leads) {
    const v = key(l) || fallback;
    map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

function PieCard({
  title,
  description,
  data,
  onSliceClick,
}: {
  title: string;
  description?: string;
  data: { name: string; value: number }[];
  onSliceClick?: (name: string) => void;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={82}
                innerRadius={36}
                paddingAngle={1}
                label={(e: any) => {
                  const pct = Math.round((e.value / total) * 100);
                  if (pct < 4) return null as any;
                  return (
                    <text
                      x={e.x}
                      y={e.y}
                      fill="hsl(var(--foreground))"
                      textAnchor={e.x > e.cx ? 'start' : 'end'}
                      dominantBaseline="central"
                      style={{ fontSize: 11, fontWeight: 500 }}
                    >
                      {`${e.name} ${pct}%`}
                    </text>
                  );
                }}
                labelLine={{ stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1 }}
                onClick={(e: any) => onSliceClick?.(e?.name)}
                style={{ cursor: onSliceClick ? 'pointer' : 'default' }}
                isAnimationActive={false}
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="hsl(var(--card))" strokeWidth={2} />
                ))}
              </Pie>
              <RTooltip
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  color: 'hsl(var(--popover-foreground))',
                  fontSize: 12,
                }}
                formatter={(v: number, name: string) => [`${v} (${Math.round((v / total) * 100)}%)`, name]}
              />
              <Legend
                wrapperStyle={{ fontSize: 12, color: 'hsl(var(--foreground))' }}
                formatter={(value) => <span style={{ color: 'hsl(var(--foreground))' }}>{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function HBarCard({
  title,
  description,
  data,
  onBarClick,
  yAxisWidth = 160,
}: {
  title: string;
  description?: string;
  data: { name: string; value: number }[];
  onBarClick?: (name: string) => void;
  yAxisWidth?: number;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div style={{ height: Math.max(220, data.length * 30 + 40) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 32 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--foreground))' }} stroke="hsl(var(--border))" />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 12, fill: 'hsl(var(--foreground))' }}
                width={yAxisWidth}
                stroke="hsl(var(--border))"
              />
              <RTooltip
                cursor={{ fill: 'hsl(var(--muted))' }}
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  color: 'hsl(var(--popover-foreground))',
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="value"
                fill="hsl(var(--primary))"
                radius={[0, 4, 4, 0]}
                onClick={(e: any) => onBarClick?.(e?.name)}
                style={{ cursor: onBarClick ? 'pointer' : 'default' }}
              >
                <LabelList dataKey="value" position="right" style={{ fill: 'hsl(var(--foreground))', fontSize: 11 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function InsightsContent() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAdmin } = useUserRole();
  const [backfilling, setBackfilling] = useState(false);
  const [backfillingThemes, setBackfillingThemes] = useState(false);
  const [scope, setScope] = useState<'all' | 'website'>('all');

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['leads'],
    queryFn: async () => {
      const all: Lead[] = [];
      let from = 0;
      const size = 1000;
      while (true) {
        const { data, error } = await supabase.from('leads').select('*').range(from, from + size - 1);
        if (error) throw error;
        if (!data?.length) break;
        all.push(...(data as Lead[]));
        if (data.length < size) break;
        from += size;
      }
      return all;
    },
  });

  const { data: websiteIds = new Set<string>() } = useQuery({
    queryKey: ['website-quote-on-site-ids'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lead_nominations')
        .select('lead_id, website_quote_status')
        .eq('nomination_type', 'Website Quote')
        .eq('website_quote_status', 'on_website');
      if (error) throw error;
      return new Set<string>((data ?? []).map((n: any) => n.lead_id));
    },
  });

  // Mirror gallery baseline visibility (useLeadsFilters): same rules, no user filters applied
  const baseVisible = useMemo(() => leads.filter(l => {
    if (l.source === 'g2' && (!l.company || l.company.trim() === '')) return false;
    const quote = l.verbatim_quote?.trim() ?? '';
    const ql = quote.toLowerCase();
    if (!quote || ql === 'no quote provided' || quote.length < 50 || ql.startsWith('review pending enrichment')) return false;
    if ((!l.company || l.company.trim() === '') && l.company_size) return false;
    return true;
  }), [leads]);

  const visible = useMemo(
    () => scope === 'website' ? baseVisible.filter(l => websiteIds.has(l.id)) : baseVisible,
    [baseVisible, websiteIds, scope]
  );

  const geoData = useMemo(() => tally(visible, l => l.geo), [visible]);
  const sizeData = useMemo(() => tally(visible, l => l.company_size), [visible]);
  const useCaseData = useMemo(() => tally(visible, l => l.primary_use_case), [visible]);
  const marketingThemeData = useMemo(() => tally(visible, l => l.primary_marketing_tag), [visible]);

  // Seniority: ordered by hierarchy, not by count
  const seniorityData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of visible) {
      const k = l.seniority || 'Unknown';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    // Add any non-canonical values at the bottom (preserve them rather than drop)
    const canonical = new Set(SENIORITY_ORDER);
    const extras = [...counts.keys()].filter(k => !canonical.has(k));
    const order = [...SENIORITY_ORDER, ...extras];
    return order
      .map(name => ({ name, value: counts.get(name) || 0 }))
      .filter(d => d.value > 0);
  }, [visible]);

  const unknownGeoCount = visible.filter(l => !l.geo).length;

  const goWith = (key: 'seniority' | 'companySize' | 'useCase' | 'geo', value: string) => {
    if (!value || value === 'Unknown' && key !== 'geo') return; // allow GEO=Unknown
    navigate(`/?${key}=${encodeURIComponent(value)}`);
  };

  const runBackfill = async () => {
    setBackfilling(true);
    try {
      let total = 0;
      for (let i = 0; i < 20; i++) {
        const { data, error } = await supabase.functions.invoke('backfill-geo', { body: { limit: 200 } });
        if (error) throw error;
        const processed = data?.processed ?? 0;
        total += processed;
        if (processed === 0) break;
      }
      toast.success(`Classified ${total} leads`);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    } catch (e: any) {
      toast.error(e?.message || 'Backfill failed');
    } finally {
      setBackfilling(false);
    }
  };

  const runThemeBackfill = async () => {
    setBackfillingThemes(true);
    try {
      let total = 0;
      for (let i = 0; i < 100; i++) {
        const { data, error } = await supabase.functions.invoke('backfill-marketing-themes', { body: { limit: 200 } });
        if (error) throw error;
        const processed = data?.processed ?? 0;
        total += processed;
        if (processed === 0) break;
      }
      toast.success(`Tagged ${total} leads with marketing themes`);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    } catch (e: any) {
      toast.error(e?.message || 'Theme backfill failed');
    } finally {
      setBackfillingThemes(false);
    }
  };

  const updateGeo = async (id: string, geo: Geo) => {
    const { error } = await supabase.from('leads').update({ geo }).eq('id', id);
    if (error) return toast.error('Failed to update');
    toast.success('GEO updated');
    queryClient.invalidateQueries({ queryKey: ['leads'] });
  };

  const unknownLeads = visible.filter(l => !l.geo).slice(0, 50);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PortalHeader />
      <main className="flex-1 p-6 space-y-6 max-w-[1400px] mx-auto w-full">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Insights</h1>
            <p className="text-sm text-muted-foreground">
              Distribution across {visible.length} {scope === 'website' ? 'website-quote' : 'qualified'} leads. Click any segment to filter the gallery.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tabs value={scope} onValueChange={(v) => setScope(v as 'all' | 'website')}>
              <TabsList>
                <TabsTrigger value="all">All qualified</TabsTrigger>
                <TabsTrigger value="website">Website quotes</TabsTrigger>
              </TabsList>
            </Tabs>
            {isAdmin && (
              <>
                {unknownGeoCount > 0 && <Badge variant="secondary">{unknownGeoCount} missing GEO</Badge>}
                <Button onClick={runBackfill} disabled={backfilling || unknownGeoCount === 0} size="sm">
                  {backfilling ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                  AI-classify GEO
                </Button>
                {(() => {
                  const missingThemes = baseVisible.filter(l => !l.primary_marketing_tag).length;
                  return (
                    <>
                      {missingThemes > 0 && <Badge variant="secondary">{missingThemes} missing theme</Badge>}
                      <Button onClick={runThemeBackfill} disabled={backfillingThemes || missingThemes === 0} size="sm">
                        {backfillingThemes ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                        AI-classify themes
                      </Button>
                    </>
                  );
                })()}
              </>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <PieCard
                title="GEO"
                description="Geographic region of company HQ"
                data={geoData}
                onSliceClick={(name) => goWith('geo', name)}
              />
              <PieCard
                title="Company Size"
                data={sizeData}
                onSliceClick={(name) => goWith('companySize', name)}
              />
              <HBarCard
                title="Seniority"
                description="Ordered by standard hierarchy (most senior at top)"
                data={seniorityData}
                onBarClick={(name) => goWith('seniority', name)}
                yAxisWidth={170}
              />
              <HBarCard
                title="Primary Use Case"
                description="Top categories by lead count"
                data={useCaseData.slice(0, 12)}
                onBarClick={(name) => goWith('useCase', name)}
                yAxisWidth={180}
              />
              <HBarCard
                title="Marketing Theme"
                description="Distribution by primary marketing theme"
                data={marketingThemeData.slice(0, 12)}
                yAxisWidth={200}
              />
            </div>

            {isAdmin && unknownLeads.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Globe2 className="h-4 w-4" />
                    Manually set GEO
                  </CardTitle>
                  <CardDescription>Showing first {unknownLeads.length} of {unknownGeoCount} leads without a GEO assignment</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1.5 max-h-96 overflow-y-auto">
                    {unknownLeads.map(l => (
                      <div key={l.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-border last:border-0">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate text-foreground">{l.company}</p>
                          <p className="text-xs text-muted-foreground truncate">{l.lead_name_position || '—'}</p>
                        </div>
                        <Select onValueChange={(v) => updateGeo(l.id, v as Geo)}>
                          <SelectTrigger className="w-32 h-8 text-xs"><SelectValue placeholder="Set GEO" /></SelectTrigger>
                          <SelectContent>
                            {GEO_OPTIONS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default function Insights() {
  return <AuthGuard><InsightsContent /></AuthGuard>;
}
