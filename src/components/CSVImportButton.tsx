import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  parseCSVLine,
  detectCSVFormat,
  parseTrustRadiusReviewText,
  parseMiroExport,
  parseTrustRadiusSimple,
  parseG2Export,
  type ParsedLead,
} from '@/lib/csvParsers';

interface CSVImportButtonProps {
  onImportComplete: () => void;
}

export function CSVImportButton({ onImportComplete }: CSVImportButtonProps) {
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
  const MAX_LEADS = 10000;
  const MAX_FIELD_LENGTH = 10000;

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      toast.error('CSV file is too large. Maximum size is 10MB.');
      return;
    }

    setIsImporting(true);
    
    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      if (lines.length < 2) {
        toast.error('CSV file is empty or has no data rows');
        return;
      }

      // Parse headers
      const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, '_'));
      console.log('Headers:', headers);

      // Detect format and parse accordingly
      const format = detectCSVFormat(headers);
      console.log('Detected format:', format);

      let leads: ParsedLead[] = [];

      switch (format) {
        case 'trustradius_review_text':
          leads = parseTrustRadiusReviewText(lines, headers);
          break;
        case 'miro_export':
          leads = parseMiroExport(lines, headers);
          break;
        case 'trustradius_simple':
          leads = parseTrustRadiusSimple(lines, headers);
          break;
        case 'g2_export':
          leads = parseG2Export(lines, headers);
          break;
        default:
          toast.error('Unrecognized CSV format. Please use a TrustRadius, G2, or Miro export.');
          return;
      }

      console.log(`Parsed ${leads.length} eligible leads from CSV`);

      if (leads.length === 0) {
        toast.error('No eligible leads found in CSV (requires rating 7+ and valid quotes)');
        return;
      }

      if (leads.length > MAX_LEADS) {
        toast.error(`Too many leads (${leads.length}). Maximum is ${MAX_LEADS} per import.`);
        return;
      }

      // Truncate fields to safe lengths
      for (const lead of leads) {
        if (lead.verbatim_quote && lead.verbatim_quote.length > MAX_FIELD_LENGTH) {
          lead.verbatim_quote = lead.verbatim_quote.slice(0, MAX_FIELD_LENGTH);
        }
        if (lead.potential_story_angle && lead.potential_story_angle.length > MAX_FIELD_LENGTH) {
          lead.potential_story_angle = lead.potential_story_angle.slice(0, MAX_FIELD_LENGTH);
        }
      }

      // Insert new leads and enrich existing ones
      const BATCH_SIZE = 50;
      let inserted = 0;
      let enriched = 0;
      let skipped = 0;
      let errors = 0;

      for (let i = 0; i < leads.length; i += BATCH_SIZE) {
        const batch = leads.slice(i, i + BATCH_SIZE);
        
        for (const lead of batch) {
          try {
            // Check for duplicates by review link or email
            let existingLead: { id: string; company: string | null; functional_role: string | null; company_size: string | null; seniority: string | null; lead_name_position: string | null; first_name: string | null; last_name: string | null; primary_use_case: string | null } | null = null;

            if (lead.review_link) {
              const { data } = await supabase
                .from('leads')
                .select('id, company, functional_role, company_size, seniority, lead_name_position, first_name, last_name, primary_use_case')
                .eq('review_link', lead.review_link)
                .maybeSingle();
              existingLead = data;
            }
            
            if (!existingLead && lead.email) {
              const { data } = await supabase
                .from('leads')
                .select('id, company, functional_role, company_size, seniority, lead_name_position, first_name, last_name, primary_use_case')
                .eq('email', lead.email)
                .maybeSingle();
              existingLead = data;
            }

            if (existingLead) {
              // Enrich: update fields that are currently null/empty
              const updates: Record<string, string | null> = {};
              
              if (!existingLead.company && lead.company) updates.company = lead.company;
              if (!existingLead.functional_role && lead.functional_role) updates.functional_role = lead.functional_role;
              if (!existingLead.company_size && lead.company_size) updates.company_size = lead.company_size;
              if (!existingLead.seniority && lead.seniority) updates.seniority = lead.seniority;
              if (!existingLead.first_name && lead.first_name) updates.first_name = lead.first_name;
              if (!existingLead.last_name && lead.last_name) updates.last_name = lead.last_name;
              if (!existingLead.primary_use_case && lead.primary_use_case) updates.primary_use_case = lead.primary_use_case;
              if (!existingLead.lead_name_position && lead.lead_name_position) updates.lead_name_position = lead.lead_name_position;
              // Update lead_name_position if it's missing the role part
              if (existingLead.lead_name_position && !existingLead.lead_name_position.includes(',') && lead.functional_role) {
                updates.lead_name_position = `${existingLead.lead_name_position}, ${lead.functional_role}`;
              }

              if (Object.keys(updates).length > 0) {
                const { error } = await supabase
                  .from('leads')
                  .update(updates)
                  .eq('id', existingLead.id);
                
                if (error) {
                  console.error('Update error:', error.message);
                  errors++;
                } else {
                  enriched++;
                }
              } else {
                skipped++;
              }
              continue;
            }
            
            // Insert new lead
            const { error } = await supabase.from('leads').insert({
              ...lead,
              functional_role: lead.functional_role,
              seniority: lead.seniority,
              priority: lead.priority,
            });
            
            if (error) {
              console.error('Insert error:', error.message);
              if (errors === 0) {
                toast.error(`Database error: ${error.message}`);
              }
              errors++;
            } else {
              inserted++;
            }
          } catch (e) {
            console.error('Lead error:', e);
            errors++;
          }
        }

        // Update progress
        const progress = Math.round(((i + batch.length) / leads.length) * 100);
        toast.loading(`Importing leads... ${progress}%`, { id: 'import-progress' });
      }

      toast.dismiss('import-progress');
      toast.success(`Imported ${inserted} new leads, enriched ${enriched} existing (${skipped} unchanged, ${errors} errors)`);
      onImportComplete();

    } catch (error) {
      console.error('Import error:', error);
      toast.error('Failed to import CSV');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        accept=".csv"
        onChange={handleFileSelect}
        className="hidden"
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => fileInputRef.current?.click()}
        disabled={isImporting}
      >
        {isImporting ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Upload className="mr-2 h-4 w-4" />
        )}
        Import CSV
      </Button>
    </>
  );
}
