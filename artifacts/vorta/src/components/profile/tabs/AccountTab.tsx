import { useState, useEffect } from "react";
import { User, Mail, Calendar, Phone, MapPin, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useGetMe, useUpdateProfile, getGetMeQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Field, TextField } from "@/components/kyc/form";

export function AccountTab() {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useGetMe();
  const updateMut = useUpdateProfile();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setPhoneNumber(user.phoneNumber || "");
      setDirty(false);
    }
  }, [user]);

  const markDirty = () => setDirty(true);

  const handleSave = () => {
    updateMut.mutate({ data: { firstName, lastName, phoneNumber: phoneNumber || null } }, {
      onSuccess: () => {
        toast.success("Profile updated");
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setDirty(false);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Failed to update"),
    });
  };

  const handleCancel = () => {
    if (!user) return;
    setFirstName(user.firstName || "");
    setLastName(user.lastName || "");
    setPhoneNumber(user.phoneNumber || "");
    setDirty(false);
  };

  if (isLoading || !user) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Identity Hero Card */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
        <div className="h-24 bg-gradient-to-br from-primary/20 via-primary/5 to-transparent" />
        <CardContent className="pt-0 pb-6 px-6 -mt-12">
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
            <div className="w-20 h-20 rounded-2xl bg-secondary/60 border-4 border-background flex items-center justify-center shrink-0 shadow-lg">
              <User className="w-8 h-8 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0 pb-1">
              <h2 className="text-xl font-semibold tracking-tight truncate">
                {user.firstName} {user.lastName}
              </h2>
              <div className="text-sm text-muted-foreground truncate">
                @{user.username}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={user.kycStatus === "APPROVED" ? "APPROVED" : "PENDING"} />
              {user.twoFactorEnabled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20 text-[10px] uppercase tracking-[0.1em] font-medium">
                  2FA on
                </span>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <IdentityRow icon={Mail} label="Email" value={user.email} />
            <IdentityRow icon={Calendar} label="Member since" value={format(new Date(user.createdAt), "MMM yyyy")} />
            {user.phoneNumber && <IdentityRow icon={Phone} label="Phone" value={user.phoneNumber} />}
            {user.country && <IdentityRow icon={MapPin} label="Country" value={user.country} />}
          </div>
        </CardContent>
      </Card>

      {/* Personal Info Edit */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Personal information</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Edit basic details. For KYC-verified information (legal name, address, DOB), visit the Verification tab.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Display first name"
              value={firstName}
              onChange={(v) => { setFirstName(v); markDirty(); }}
              placeholder="First name"
            />
            <TextField
              label="Display last name"
              value={lastName}
              onChange={(v) => { setLastName(v); markDirty(); }}
              placeholder="Last name"
            />
          </div>
          <TextField
            label="Phone number"
            value={phoneNumber}
            onChange={(v) => { setPhoneNumber(v); markDirty(); }}
            placeholder="+1 234 567 8900"
            inputMode="tel"
          />

          {/* Read-only fields (identity-critical, not editable here) */}
          <div className="pt-3 border-t border-border/40">
            <div className="text-xs uppercase tracking-[0.1em] text-muted-foreground mb-3">
              Read-only
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Email" hint="Contact support to change">
                <div className="rounded-md border border-border/50 bg-secondary/20 px-3 py-2 text-sm font-mono text-muted-foreground">
                  {user.email}
                </div>
              </Field>
              <Field label="Username" hint="Set during registration, cannot be changed">
                <div className="rounded-md border border-border/50 bg-secondary/20 px-3 py-2 text-sm font-mono text-muted-foreground">
                  @{user.username}
                </div>
              </Field>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {dirty && (
              <Button variant="ghost" size="sm" onClick={handleCancel} disabled={updateMut.isPending}>
                Cancel
              </Button>
            )}
            <Button size="sm" onClick={handleSave} disabled={!dirty || updateMut.isPending}>
              {updateMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Save changes
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function IdentityRow({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{label}</div>
        <div className="text-xs text-foreground truncate mt-0.5">{value}</div>
      </div>
    </div>
  );
}
