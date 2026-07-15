import { ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserRole } from '@/hooks/useUserRole';
import { Loader2 } from 'lucide-react';

interface AuthGuardProps {
  children: ReactNode;
  requireAdmin?: boolean;
  requireApproved?: boolean;
}

export function AuthGuard({ children, requireAdmin = false, requireApproved = true }: AuthGuardProps) {
  const { user, role, isLoading, isAdmin, isApproved, isPending } = useUserRole();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      navigate('/auth');
      return;
    }

    if (requireAdmin && !isAdmin) {
      navigate('/');
      return;
    }

    if (requireApproved && isPending) {
      navigate('/pending-approval');
      return;
    }
  }, [user, role, isLoading, isAdmin, isApproved, isPending, requireAdmin, requireApproved, navigate]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  if (requireAdmin && !isAdmin) return null;
  if (requireApproved && isPending) return null;

  return <>{children}</>;
}
