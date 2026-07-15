import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { LeadNomination, NominationType, WebsiteQuoteStatus } from '@/types/nominations';

export function useNominations() {
  const queryClient = useQueryClient();

  const { data: nominations = [], isLoading } = useQuery({
    queryKey: ['lead_nominations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lead_nominations')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as LeadNomination[];
    },
  });

  const toggleNomination = useMutation({
    mutationFn: async ({ leadId, type }: { leadId: string; type: NominationType }) => {
      const existing = nominations.find(
        (n) => n.lead_id === leadId && n.nomination_type === type
      );
      if (existing) {
        const { error } = await supabase
          .from('lead_nominations')
          .delete()
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Not authenticated');
        const { error } = await supabase
          .from('lead_nominations')
          .insert({ lead_id: leadId, nomination_type: type, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead_nominations'] });
    },
  });

  const updateWebsiteQuoteStatus = useMutation({
    mutationFn: async ({ nominationId, status }: { nominationId: string; status: WebsiteQuoteStatus }) => {
      const { error } = await supabase
        .from('lead_nominations')
        .update({ website_quote_status: status } as any)
        .eq('id', nominationId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead_nominations'] });
    },
  });

  const updateCuratedQuote = useMutation({
    mutationFn: async ({ nominationId, curatedQuote }: { nominationId: string; curatedQuote: string | null }) => {
      const { error } = await supabase
        .from('lead_nominations')
        .update({ curated_quote: curatedQuote } as any)
        .eq('id', nominationId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead_nominations'] });
    },
  });

  const updateLinkedinUrl = useMutation({
    mutationFn: async ({ nominationId, linkedinUrl }: { nominationId: string; linkedinUrl: string | null }) => {
      const { error } = await supabase
        .from('lead_nominations')
        .update({ linkedin_url: linkedinUrl } as any)
        .eq('id', nominationId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead_nominations'] });
    },
  });

  const getNominationsForLead = (leadId: string) =>
    nominations.filter((n) => n.lead_id === leadId);

  const getNominatedLeadIds = () =>
    [...new Set(nominations.map((n) => n.lead_id))];

  const getNominationsByType = (type: NominationType) =>
    nominations.filter((n) => n.nomination_type === type);

  return {
    nominations,
    isLoading,
    toggleNomination,
    updateWebsiteQuoteStatus,
    updateCuratedQuote,
    updateLinkedinUrl,
    getNominationsForLead,
    getNominatedLeadIds,
    getNominationsByType,
  };
}
