import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { ClipboardCheck, ChevronDown, Check, X, Circle, Pencil, Globe } from 'lucide-react';
import { NOMINATION_TYPES, type NominationType, type LeadNomination, type WebsiteQuoteStatus } from '@/types/nominations';
import { cn } from '@/lib/utils';

interface NominationPopoverProps {
  leadId: string;
  nominations: LeadNomination[];
  onToggle: (leadId: string, type: NominationType) => void;
  onUpdateWebsiteQuoteStatus?: (nominationId: string, status: WebsiteQuoteStatus) => void;
  onUpdateCuratedQuote?: (nominationId: string, curatedQuote: string | null) => void;
  onUpdateLinkedinUrl?: (nominationId: string, linkedinUrl: string | null) => void;
  isAdmin: boolean;
}

const TYPE_ICONS: Record<NominationType, string> = {
  'Website Quote': '🌐',
  'White-label': '🔒',
};

const STATUS_CONFIG: Record<string, { label: string; className: string; icon: typeof Check }> = {
  approved: { label: 'Approved', className: 'bg-green-500/10 text-green-600 border-green-500/20', icon: Check },
  on_website: { label: 'On Website', className: 'bg-blue-500/10 text-blue-600 border-blue-500/20', icon: Globe },
  not_pursuing: { label: 'Not Pursuing', className: 'bg-destructive/10 text-destructive border-destructive/20', icon: X },
};

function WebsiteQuoteStatusDropdown({ nomination, onUpdate, isAdmin }: {
  nomination: LeadNomination;
  onUpdate?: (nominationId: string, status: WebsiteQuoteStatus) => void;
  isAdmin: boolean;
}) {
  const currentStatus = nomination.website_quote_status;
  const config = currentStatus ? STATUS_CONFIG[currentStatus] : null;

  if (!isAdmin && !onUpdate) {
    if (!config) return null;
    return (
      <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0 h-4", config.className)}>
        {config.label}
      </Badge>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0 h-4 rounded-full border cursor-pointer transition-colors",
            config ? config.className : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {config ? config.label : 'Status'}
          <ChevronDown className="h-2.5 w-2.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-36 bg-popover z-50" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem
          className="text-xs gap-2 cursor-pointer"
          onClick={() => onUpdate?.(nomination.id, 'approved')}
        >
          <Check className="h-3 w-3 text-green-600" />
          Approved
          {currentStatus === 'approved' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-xs gap-2 cursor-pointer"
          onClick={() => onUpdate?.(nomination.id, 'on_website')}
        >
          <Globe className="h-3 w-3 text-blue-600" />
          On Website
          {currentStatus === 'on_website' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-xs gap-2 cursor-pointer"
          onClick={() => onUpdate?.(nomination.id, 'not_pursuing')}
        >
          <X className="h-3 w-3 text-destructive" />
          Not Pursuing
          {currentStatus === 'not_pursuing' && <Check className="h-3 w-3 ml-auto" />}
        </DropdownMenuItem>
        {currentStatus && (
          <DropdownMenuItem
            className="text-xs gap-2 cursor-pointer text-muted-foreground"
            onClick={() => onUpdate?.(nomination.id, null)}
          >
            <Circle className="h-3 w-3" />
            Clear Status
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CuratedQuoteEditor({ nomination, onSave }: {
  nomination: LeadNomination;
  onSave: (nominationId: string, curatedQuote: string | null) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(nomination.curated_quote || '');

  const handleSave = () => {
    const trimmed = draft.trim();
    onSave(nomination.id, trimmed || null);
    setIsEditing(false);
  };

  if (!isEditing) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Curated Quote</span>
          <button
            onClick={() => { setDraft(nomination.curated_quote || ''); setIsEditing(true); }}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <Pencil className="h-3 w-3" />
          </button>
        </div>
        {nomination.curated_quote ? (
          <p className="text-xs italic text-foreground">"{nomination.curated_quote}"</p>
        ) : (
          <p className="text-xs text-muted-foreground italic">No curated quote — full verbatim shown</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Curated Quote</span>
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Paste a shorter version of the quote to display on the card…"
        className="text-xs min-h-[60px] resize-y"
        autoFocus
      />
      <div className="flex gap-1.5">
        <Button size="sm" variant="default" className="h-6 text-xs px-2" onClick={handleSave}>
          Save
        </Button>
        <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => setIsEditing(false)}>
          Cancel
        </Button>
        {nomination.curated_quote && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 text-xs px-2 text-destructive hover:text-destructive"
            onClick={() => { onSave(nomination.id, null); setIsEditing(false); }}
          >
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}

function LinkedInUrlEditor({ nomination, onSave }: {
  nomination: LeadNomination;
  onSave: (nominationId: string, linkedinUrl: string | null) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(nomination.linkedin_url || '');

  const handleSave = () => {
    const trimmed = draft.trim();
    onSave(nomination.id, trimmed || null);
    setIsEditing(false);
  };

  if (!isEditing) {
    return (
      <div className="flex items-center gap-1.5">
        <svg className="h-3.5 w-3.5 text-muted-foreground shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
        </svg>
        {nomination.linkedin_url ? (
          <a href={nomination.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline truncate max-w-[140px]">
            LinkedIn Profile
          </a>
        ) : (
          <span className="text-xs text-muted-foreground italic">No LinkedIn</span>
        )}
        <button
          onClick={() => { setDraft(nomination.linkedin_url || ''); setIsEditing(true); }}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <Pencil className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <svg className="h-3.5 w-3.5 text-muted-foreground shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
        </svg>
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">LinkedIn URL</span>
      </div>
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="https://linkedin.com/in/..."
        className="text-xs h-7"
        autoFocus
      />
      <div className="flex gap-1.5">
        <Button size="sm" variant="default" className="h-6 text-xs px-2" onClick={handleSave}>
          Save
        </Button>
        <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => setIsEditing(false)}>
          Cancel
        </Button>
        {nomination.linkedin_url && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 text-xs px-2 text-destructive hover:text-destructive"
            onClick={() => { onSave(nomination.id, null); setIsEditing(false); }}
          >
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}

export function NominationPopover({ leadId, nominations, onToggle, onUpdateWebsiteQuoteStatus, onUpdateCuratedQuote, onUpdateLinkedinUrl, isAdmin }: NominationPopoverProps) {
  const activeTypes = nominations.map((n) => n.nomination_type);
  const hasNominations = nominations.length > 0;
  const webNomination = nominations.find((n) => n.nomination_type === 'Website Quote');

  if (!isAdmin && !hasNominations) return null;

  // Non-admin view: show badges + curated quote editor for approved users
  if (!isAdmin) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1 items-center">
          {nominations.map((n) => (
            <div key={n.id} className="flex items-center gap-1">
              <Badge variant="outline" className="text-xs border-primary/20 bg-primary/5 text-foreground">
                {TYPE_ICONS[n.nomination_type as NominationType]} {n.nomination_type}
              </Badge>
              {n.nomination_type === 'Website Quote' && (
                <WebsiteQuoteStatusDropdown nomination={n} onUpdate={onUpdateWebsiteQuoteStatus} isAdmin={false} />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Website Quote status chip — always visible when nominated */}
      {webNomination && (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">🌐 Web Quote:</span>
          <WebsiteQuoteStatusDropdown
            nomination={webNomination}
            onUpdate={onUpdateWebsiteQuoteStatus}
            isAdmin={isAdmin}
          />
        </div>
      )}

      {/* Curated quote editor for website quotes */}
      {webNomination && onUpdateCuratedQuote && (
        <CuratedQuoteEditor nomination={webNomination} onSave={onUpdateCuratedQuote} />
      )}

      {/* LinkedIn URL editor for any nomination */}
      {nominations.length > 0 && onUpdateLinkedinUrl && (
        <LinkedInUrlEditor
          nomination={nominations[0]}
          onSave={onUpdateLinkedinUrl}
        />
      )}

      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "w-full justify-center gap-2",
              hasNominations && "border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
            )}
          >
            <ClipboardCheck className="h-4 w-4" />
            {hasNominations ? `Nominated (${nominations.length})` : 'Nominate'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-3" align="start">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
            Nominate for
          </p>
          <div className="space-y-2">
            {NOMINATION_TYPES.map((type) => {
              const isActive = activeTypes.includes(type);

              return (
                <div
                  key={type}
                  className={cn(
                    "flex items-center space-x-2 p-2 rounded-md cursor-pointer transition-colors",
                    isActive
                      ? "bg-primary/10 border border-primary/20"
                      : "hover:bg-muted"
                  )}
                  onClick={() => onToggle(leadId, type)}
                >
                  <Checkbox
                    checked={isActive}
                    className="pointer-events-none"
                  />
                  <span className="text-sm">{TYPE_ICONS[type]}</span>
                  <Label className="text-sm font-normal cursor-pointer flex-1">
                    {type}
                  </Label>
                </div>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
