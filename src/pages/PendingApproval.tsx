import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

export default function PendingApproval() {
  const { user, isApproved, isLoading } = useUserRole();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !user) {
      navigate('/auth');
    }
    if (!isLoading && isApproved) {
      navigate('/');
    }
  }, [user, isApproved, isLoading, navigate]);

  // Poll for approval status
  useEffect(() => {
    if (!user) return;

    const checkApproval = async () => {
      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (data?.role === 'approved' || data?.role === 'admin') {
        toast.success('Your account has been approved!');
        navigate('/');
      }
    };

    const interval = setInterval(checkApproval, 10000); // Check every 10 seconds
    return () => clearInterval(interval);
  }, [user, navigate]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  const handleRefresh = () => {
    window.location.reload();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-elevated animate-fade-in">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-warning/10">
              <Clock className="h-8 w-8 text-warning" />
            </div>
          </div>
          <div>
            <CardTitle className="text-2xl">Pending Approval</CardTitle>
            <CardDescription className="mt-2">
              Your account is awaiting administrator approval
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg bg-muted/50 p-4 text-center">
            <p className="text-sm text-muted-foreground">
              You've successfully created an account. An administrator will review and approve your access shortly.
            </p>
          </div>

          <div className="text-center text-sm text-muted-foreground">
            <p>Signed in as:</p>
            <p className="font-medium text-foreground">{user?.email}</p>
          </div>

          <div className="flex flex-col gap-2">
            <Button variant="outline" onClick={handleRefresh} className="w-full">
              <RefreshCw className="mr-2 h-4 w-4" />
              Check Status
            </Button>
            <Button variant="ghost" onClick={handleSignOut} className="w-full text-muted-foreground">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
