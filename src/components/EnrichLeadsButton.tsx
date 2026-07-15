import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface EnrichLeadsButtonProps {
  onEnrichComplete?: () => void;
}

export function EnrichLeadsButton({ onEnrichComplete }: EnrichLeadsButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);

  const handleEnrich = async () => {
    setIsEnriching(true);
    try {
      const { data, error } = await supabase.functions.invoke('enrich-leads');

      if (error) throw error;

      if (data.success) {
        const updatedCount = data.results?.filter((r: any) => r.updated).length || 0;
        toast.success(`Enriched ${updatedCount} leads with data from review pages`);
        setIsOpen(false);
        onEnrichComplete?.();
      } else {
        throw new Error(data.error || 'Enrichment failed');
      }
    } catch (error: any) {
      console.error('Enrich error:', error);
      toast.error(error.message || 'Failed to enrich leads');
    } finally {
      setIsEnriching(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Sparkles className="mr-2 h-4 w-4" />
          Enrich from Reviews
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enrich Lead Data</DialogTitle>
          <DialogDescription>
            This will scrape review links to extract accurate job titles and company sizes. 
            Only leads with review links will be processed. Data from the CSV is kept as fallback when scraping doesn't find information.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm text-muted-foreground">
            <strong>Company size mapping:</strong>
          </p>
          <ul className="text-sm text-muted-foreground mt-2 space-y-1">
            <li>• Enterprise: 1001+ employees</li>
            <li>• Mid-market: 201-1000 employees</li>
            <li>• Small-business: 0-200 employees</li>
          </ul>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleEnrich} disabled={isEnriching}>
            {isEnriching ? (
              <>
                <Sparkles className="mr-2 h-4 w-4 animate-pulse" />
                Enriching...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Start Enrichment
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
