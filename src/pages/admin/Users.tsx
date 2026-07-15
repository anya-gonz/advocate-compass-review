import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { AuthGuard } from '@/components/AuthGuard';
import { PortalHeader } from '@/components/PortalHeader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ArrowLeft, MoreHorizontal, Shield, UserCheck, UserX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { AppRole } from '@/types/leads';
import { format } from 'date-fns';

interface UserWithRole {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
  email?: string;
}

function UsersContent() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('list-users');
      if (error) throw error;
      return (data as UserWithRole[]) || [];
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: AppRole }) => {
      const { error } = await supabase
        .from('user_roles')
        .update({ role: newRole })
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('User role updated');
    },
    onError: (error: any) => {
      toast.error('Failed to update user role');
      console.error('Error updating role:', error);
    },
  });

  const getRoleBadge = (role: AppRole) => {
    switch (role) {
      case 'admin':
        return (
          <Badge className="bg-source-sidekick/10 text-source-sidekick border-source-sidekick/20">
            <Shield className="mr-1 h-3 w-3" />
            Admin
          </Badge>
        );
      case 'approved':
        return (
          <Badge className="bg-success/10 text-success border-success/20">
            <UserCheck className="mr-1 h-3 w-3" />
            Approved
          </Badge>
        );
      case 'pending':
        return (
          <Badge className="bg-warning/10 text-warning border-warning/20">
            Pending
          </Badge>
        );
      default:
        return <Badge variant="outline">{role}</Badge>;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PortalHeader />

      <main className="flex-1 p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-semibold">User Management</h1>
              <p className="text-sm text-muted-foreground">
                Manage user access and permissions
              </p>
            </div>
          </div>

          <div className="rounded-xl border bg-card shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      No users found
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="text-sm">
                        {user.email || <span className="text-muted-foreground font-mono">{user.user_id.substring(0, 8)}...</span>}
                      </TableCell>
                      <TableCell>{getRoleBadge(user.role)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(user.created_at), 'MMM d, yyyy')}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {user.role === 'pending' && (
                              <DropdownMenuItem
                                onClick={() => updateRoleMutation.mutate({ userId: user.user_id, newRole: 'approved' })}
                              >
                                <UserCheck className="mr-2 h-4 w-4 text-success" />
                                Approve User
                              </DropdownMenuItem>
                            )}
                            {user.role !== 'admin' && (
                              <DropdownMenuItem
                                onClick={() => updateRoleMutation.mutate({ userId: user.user_id, newRole: 'admin' })}
                              >
                                <Shield className="mr-2 h-4 w-4 text-source-sidekick" />
                                Make Admin
                              </DropdownMenuItem>
                            )}
                            {user.role === 'approved' && (
                              <DropdownMenuItem
                                onClick={() => updateRoleMutation.mutate({ userId: user.user_id, newRole: 'pending' })}
                              >
                                <UserX className="mr-2 h-4 w-4 text-destructive" />
                                Revoke Access
                              </DropdownMenuItem>
                            )}
                            {user.role === 'admin' && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => updateRoleMutation.mutate({ userId: user.user_id, newRole: 'approved' })}
                                  className="text-muted-foreground"
                                >
                                  <UserCheck className="mr-2 h-4 w-4" />
                                  Remove Admin
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AdminUsers() {
  return (
    <AuthGuard requireAdmin>
      <UsersContent />
    </AuthGuard>
  );
}
