import { useState } from "react";
import { Wallet, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListDepositWallets,
  useAdminCreateDepositWallet,
  useAdminUpdateDepositWallet,
  useAdminUpdateDepositWalletWithdrawConfig,
  useAdminDeleteDepositWallet,
  getAdminListDepositWalletsQueryKey,
} from "@workspace/api-client-react";
import type { DepositWallet } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface FormState {
  asset: string;
  network: string;
  address: string;
  label: string;
  minDeposit: string;
  confirmationsRequired: number;
  isActive: boolean;
  withdrawEnabled: boolean;
  maxWithdrawPerTxUnverified: string;
  maxWithdrawPerTxVerified: string;
}

const EMPTY_FORM: FormState = {
  asset: "", network: "", address: "", label: "",
  minDeposit: "0", confirmationsRequired: 1, isActive: true,
  withdrawEnabled: true, maxWithdrawPerTxUnverified: "", maxWithdrawPerTxVerified: "",
};

export default function AdminDepositWallets() {
  const queryClient = useQueryClient();
  const { data: wallets, isLoading } = useAdminListDepositWallets();
  const createMut = useAdminCreateDepositWallet();
  const updateMut = useAdminUpdateDepositWallet();
  const withdrawConfigMut = useAdminUpdateDepositWalletWithdrawConfig();
  const deleteMut = useAdminDeleteDepositWallet();

  const [editing, setEditing] = useState<DepositWallet | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<DepositWallet | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getAdminListDepositWalletsQueryKey() });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (w: DepositWallet) => {
    setEditing(w);
    setForm({
      asset: w.asset, network: w.network, address: w.address,
      label: w.label ?? "", minDeposit: w.minDeposit,
      confirmationsRequired: w.confirmationsRequired, isActive: w.isActive,
      withdrawEnabled: w.withdrawEnabled ?? true,
      maxWithdrawPerTxUnverified: w.maxWithdrawPerTxUnverified ?? "",
      maxWithdrawPerTxVerified: w.maxWithdrawPerTxVerified ?? "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!form.asset.trim() || !form.network.trim() || !form.address.trim()) {
      toast.error("Asset, network, and address are required");
      return;
    }
    if (editing) {
      // Run both updates in parallel: deposit-side fields + withdraw-side config
      const updateCore = updateMut.mutateAsync({
        id: editing.id,
        data: {
          address: form.address, label: form.label || null,
          minDeposit: form.minDeposit, confirmationsRequired: form.confirmationsRequired,
          isActive: form.isActive,
        },
      });
      const updateWithdraw = withdrawConfigMut.mutateAsync({
        id: editing.id,
        data: {
          withdrawEnabled: form.withdrawEnabled,
          maxWithdrawPerTxUnverified: form.maxWithdrawPerTxUnverified.trim() || null,
          maxWithdrawPerTxVerified: form.maxWithdrawPerTxVerified.trim() || null,
        },
      });
      Promise.all([updateCore, updateWithdraw])
        .then(() => { toast.success("Wallet updated"); setDialogOpen(false); refresh(); })
        .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Update failed"));
    } else {
      createMut.mutate(
        { data: {
          asset: form.asset.trim(), network: form.network.trim(),
          address: form.address.trim(), label: form.label || null,
          minDeposit: form.minDeposit, confirmationsRequired: form.confirmationsRequired,
          isActive: form.isActive,
        }},
        {
          onSuccess: async (created) => {
            // Apply withdraw config to the freshly created wallet
            try {
              await withdrawConfigMut.mutateAsync({
                id: created.id,
                data: {
                  withdrawEnabled: form.withdrawEnabled,
                  maxWithdrawPerTxUnverified: form.maxWithdrawPerTxUnverified.trim() || null,
                  maxWithdrawPerTxVerified: form.maxWithdrawPerTxVerified.trim() || null,
                },
              });
            } catch (err) {
              toast.error("Wallet created, but withdraw config failed: " + (err instanceof Error ? err.message : "unknown"));
            }
            toast.success("Wallet created");
            setDialogOpen(false);
            refresh();
          },
          onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Create failed"),
        },
      );
    }
  };

  const handleToggleActive = (w: DepositWallet, next: boolean) => {
    updateMut.mutate(
      { id: w.id, data: { isActive: next } },
      {
        onSuccess: () => { toast.success(next ? "Wallet activated" : "Wallet deactivated"); refresh(); },
        onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Toggle failed"),
      },
    );
  };

  const handleDelete = () => {
    if (!deleting) return;
    deleteMut.mutate(
      { id: deleting.id },
      {
        onSuccess: () => { toast.success("Wallet deleted"); setDeleting(null); refresh(); },
        onError: (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Delete failed");
          setDeleting(null);
        },
      },
    );
  };

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Deposit Wallets"
        description="Configure the receiving addresses users see when they deposit."
        actions={<Button onClick={openCreate}><Plus className="w-4 h-4 mr-1.5" />Add wallet</Button>}
      />

      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
            </div>
          ) : !wallets || wallets.length === 0 ? (
            <EmptyState
              icon={Wallet} title="No deposit wallets yet"
              description="Add your first receiving address. Users won't be able to deposit until at least one active wallet exists."
              className="border-0 rounded-none bg-transparent"
              action={<Button onClick={openCreate}><Plus className="w-4 h-4 mr-1.5" />Add wallet</Button>}
            />
          ) : (
            <div className="divide-y divide-border/50">
              {wallets.map((w) => (
                <div key={w.id} className="p-4 flex items-center gap-4 hover:bg-secondary/10">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-sm font-semibold">{w.asset}</span>
                      <span className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground px-2 py-0.5 rounded-full bg-secondary/50 border border-border/50">
                        {w.network}
                      </span>
                      {w.label && <span className="text-xs text-muted-foreground">· {w.label}</span>}
                    </div>
                    <code className="font-mono text-xs text-muted-foreground break-all">{w.address}</code>
                    <div className="text-[11px] text-muted-foreground mt-1 font-mono">
                      Min: {w.minDeposit} · Confirmations: {w.confirmationsRequired}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Switch checked={w.isActive} onCheckedChange={(v) => handleToggleActive(w, v)} disabled={updateMut.isPending} />
                    <Button variant="ghost" size="icon" onClick={() => openEdit(w)} className="h-8 w-8">
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleting(w)} className="h-8 w-8 text-danger hover:text-danger">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit deposit wallet" : "Add deposit wallet"}</DialogTitle>
            <DialogDescription>
              {editing ? "Asset and network can't be changed once created." : "Pick any asset/network combination users should be able to deposit."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Asset</label>
                <Input value={form.asset} disabled={!!editing} onChange={(e) => setForm({...form, asset: e.target.value})} placeholder="USDT" className="font-mono" />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Network</label>
                <Input value={form.network} disabled={!!editing} onChange={(e) => setForm({...form, network: e.target.value})} placeholder="TRC20" className="font-mono" />
              </div>
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Receiving address</label>
              <Input value={form.address} onChange={(e) => setForm({...form, address: e.target.value})} placeholder="TXyz..." className="font-mono text-xs" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Label (optional)</label>
              <Input value={form.label} onChange={(e) => setForm({...form, label: e.target.value})} placeholder="Main USDT receiving wallet" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Minimum deposit</label>
                <Input value={form.minDeposit} onChange={(e) => setForm({...form, minDeposit: e.target.value})} placeholder="0" className="font-mono" />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">Confirmations</label>
                <Input type="number" min="0" value={form.confirmationsRequired} onChange={(e) => setForm({...form, confirmationsRequired: parseInt(e.target.value) || 0})} className="font-mono" />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-secondary/20 px-3 py-2.5">
              <div>
                <div className="text-sm font-medium">Active</div>
                <div className="text-xs text-muted-foreground">Inactive wallets are hidden from users</div>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({...form, isActive: v})} />
            </div>

            <div className="rounded-lg border border-border/60 bg-secondary/10 p-3 space-y-3">
              <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground font-semibold">
                Withdrawals
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Allow withdrawals</div>
                  <div className="text-xs text-muted-foreground">If off, users see this asset as withdraw-disabled</div>
                </div>
                <Switch checked={form.withdrawEnabled} onCheckedChange={(v) => setForm({...form, withdrawEnabled: v})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                    Max per tx · unverified
                  </label>
                  <Input
                    value={form.maxWithdrawPerTxUnverified}
                    onChange={(e) => setForm({...form, maxWithdrawPerTxUnverified: e.target.value})}
                    placeholder="blank = blocked"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-1.5 block">
                    Max per tx · verified
                  </label>
                  <Input
                    value={form.maxWithdrawPerTxVerified}
                    onChange={(e) => setForm({...form, maxWithdrawPerTxVerified: e.target.value})}
                    placeholder="blank = no cap"
                    className="font-mono"
                  />
                </div>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Blank on <span className="font-mono">unverified</span> blocks unverified users entirely.
                Blank on <span className="font-mono">verified</span> means no cap.
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={createMut.isPending || updateMut.isPending || withdrawConfigMut.isPending}>
              {(createMut.isPending || updateMut.isPending || withdrawConfigMut.isPending) ? <Loader2 className="w-4 h-4 animate-spin" /> : (editing ? "Save changes" : "Create wallet")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this deposit wallet?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && <>This will remove the <span className="font-mono">{deleting.asset}</span> on <span className="font-mono">{deleting.network}</span> entry. Users with active sessions on this wallet will block the delete — deactivate instead if needed.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-danger hover:bg-danger/90 text-danger-foreground">
              {deleteMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
