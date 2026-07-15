import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SyncMiroButtonProps {
  onSyncComplete?: () => void;
}

export function SyncMiroButton({ onSyncComplete }: SyncMiroButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [boardId, setBoardId] = useState('');
  const [tableId, setTableId] = useState('');

  const handleSync = async () => {
    if (!boardId || !tableId) {
      toast.error('Please enter both Board ID and Table ID');
      return;
    }

    setIsSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke('sync-miro-leads', {
        body: { boardId, tableId },
      });

      if (error) throw error;

      if (data.success) {
        toast.success(data.message);
        setIsOpen(false);
        onSyncComplete?.();
      } else {
        throw new Error(data.error || 'Sync failed');
      }
    } catch (error: any) {
      console.error('Sync error:', error);
      toast.error(error.message || 'Failed to sync leads from Miro');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <RefreshCw className="mr-2 h-4 w-4" />
          Sync from Miro
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sync Leads from Miro</DialogTitle>
          <DialogDescription>
            Enter your Miro board and table IDs to sync leads. The table ID can be found in the URL when you click on a table.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="boardId">Board ID</Label>
            <Input
              id="boardId"
              placeholder="e.g., uXjVLf-GKoQ="
              value={boardId}
              onChange={(e) => setBoardId(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Found in the Miro board URL: miro.com/app/board/[BOARD_ID]/
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tableId">Table ID</Label>
            <Input
              id="tableId"
              placeholder="e.g., 3458764620396830631"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Found in the URL when viewing a table: ?moveToWidget=[TABLE_ID]
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSync} disabled={isSyncing}>
            {isSyncing ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Syncing...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Sync Leads
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
