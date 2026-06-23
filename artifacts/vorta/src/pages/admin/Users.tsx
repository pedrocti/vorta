import { useState } from "react";
import { format } from "date-fns";
import { ShieldBan, ShieldCheck, MoreHorizontal, Loader2, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { useGetAdminUsers, useSuspendUser, getGetAdminUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function AdminUsers() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [suspendReason, setSuspendReason] = useState("");

  const { data, isLoading } = useGetAdminUsers({
    page,
    limit: 20,
    ...(search && { search }),
    ...(role !== "ALL" && { role }),
    ...(status !== "ALL" && { kycStatus: status }),
  });

  const suspendMut = useSuspendUser();

  const handleSuspendToggle = () => {
    if (!selectedUser) return;
    
    suspendMut.mutate({
      id: selectedUser.id,
      data: {
        suspended: !selectedUser.isSuspended,
        reason: suspendReason || (selectedUser.isSuspended ? "Unsuspend" : "Manual suspension by admin"),
      }
    }, {
      onSuccess: () => {
        toast.success(`User successfully ${selectedUser.isSuspended ? 'unsuspended' : 'suspended'}`);
        setSuspendDialogOpen(false);
        setSuspendReason("");
        setSelectedUser(null);
        queryClient.invalidateQueries({ queryKey: getGetAdminUsersQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to update user status");
      }
    });
  };

  const openSuspendDialog = (user: any) => {
    setSelectedUser(user);
    setSuspendReason("");
    setSuspendDialogOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="User Management" 
        description="View and manage platform users."
      />

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex-1">
          <Input 
            placeholder="Search by email, name, or username..." 
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="bg-card"
          />
        </div>
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card border-border">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Roles</SelectItem>
            <SelectItem value="USER">User</SelectItem>
            <SelectItem value="ADMIN">Admin</SelectItem>
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] bg-card border-border">
            <SelectValue placeholder="KYC Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All KYC</SelectItem>
            <SelectItem value="APPROVED">Approved</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="NOT_STARTED">Not Started</SelectItem>
            <SelectItem value="REJECTED">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="px-6 py-4 space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : data?.users.length === 0 ? (
            <EmptyState 
              icon={UsersIcon}
              title="No users found"
              description="No users match the current search filters."
              className="border-0 rounded-none bg-transparent"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border/50 hover:bg-transparent">
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>KYC Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.users.map((user) => (
                  <TableRow key={user.id} className="border-border/50 border-b">
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{user.firstName} {user.lastName}</span>
                        <span className="text-xs text-muted-foreground">{user.email}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-medium px-2 py-1 rounded-md bg-secondary text-secondary-foreground">
                        {user.role}
                      </span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={user.kycStatus} className="text-[10px] h-5 px-1.5" />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(user.createdAt), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell>
                      {user.isSuspended ? (
                        <span className="text-xs font-medium px-2 py-1 rounded-md bg-danger/10 text-danger border border-danger/20 flex w-fit items-center gap-1">
                          <ShieldBan className="w-3 h-3" /> Suspended
                        </span>
                      ) : (
                        <span className="text-xs font-medium px-2 py-1 rounded-md bg-success/10 text-success border border-success/20 flex w-fit items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Active
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => openSuspendDialog(user)} className={user.isSuspended ? "text-success" : "text-danger"}>
                            {user.isSuspended ? <ShieldCheck className="w-4 h-4 mr-2" /> : <ShieldBan className="w-4 h-4 mr-2" />}
                            {user.isSuspended ? "Unsuspend User" : "Suspend User"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {data && data.total > data.limit && (
        <div className="flex justify-center items-center gap-4 mt-6">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {Math.ceil(data.total / data.limit)}
          </span>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setPage(p => p + 1)}
            disabled={page >= Math.ceil(data.total / data.limit)}
          >
            Next
          </Button>
        </div>
      )}

      <Dialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedUser?.isSuspended ? 'Unsuspend' : 'Suspend'} User</DialogTitle>
            <DialogDescription>
              Are you sure you want to {selectedUser?.isSuspended ? 'unsuspend' : 'suspend'} {selectedUser?.email}?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input 
              placeholder="Reason for action (optional)" 
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendDialogOpen(false)}>Cancel</Button>
            <Button 
              variant={selectedUser?.isSuspended ? "default" : "destructive"}
              onClick={handleSuspendToggle}
              disabled={suspendMut.isPending}
            >
              {suspendMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {selectedUser?.isSuspended ? 'Unsuspend' : 'Suspend'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
