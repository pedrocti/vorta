import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, ShieldAlert, Key, User, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { 
  useGetMe, 
  useChangePassword, 
  useSetup2fa, 
  useDisable2fa, 
  useVerify2fa,
  useUpdateProfile
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(10, "New password must be at least 10 characters"),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type PasswordFormValues = z.infer<typeof passwordSchema>;

const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phoneNumber: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function Profile() {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useGetMe();
  
  const changePasswordMut = useChangePassword();
  const updateProfileMut = useUpdateProfile();
  const setup2faMut = useSetup2fa();
  const disable2faMut = useDisable2fa();
  const verify2faMut = useVerify2fa();

  const [setupData, setSetupData] = useState<{ qrCode: string; secret: string; backupCodes: string[] } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [is2FADialogOpen, setIs2FADialogOpen] = useState(false);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      firstName: user?.firstName || "",
      lastName: user?.lastName || "",
      phoneNumber: user?.phoneNumber || "",
    },
  });

  const onPasswordSubmit = (data: PasswordFormValues) => {
    changePasswordMut.mutate({
      data: {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }
    }, {
      onSuccess: () => {
        toast.success("Password changed successfully");
        passwordForm.reset();
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to change password");
      }
    });
  };

  const onProfileSubmit = (data: ProfileFormValues) => {
    updateProfileMut.mutate({
      data
    }, {
      onSuccess: () => {
        toast.success("Profile updated successfully");
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to update profile");
      }
    });
  };

  const handleSetup2FA = () => {
    setup2faMut.mutate(undefined, {
      onSuccess: (data) => {
        setSetupData(data);
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to initiate 2FA setup");
      }
    });
  };

  const handleVerify2FA = () => {
    if (verifyCode.length < 6) return;
    verify2faMut.mutate({
      data: { code: verifyCode }
    }, {
      onSuccess: () => {
        toast.success("2FA enabled successfully");
        setIs2FADialogOpen(false);
        setSetupData(null);
        setVerifyCode("");
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Invalid code");
      }
    });
  };

  const handleDisable2FA = () => {
    disable2faMut.mutate({} as any, {
      onSuccess: () => {
        toast.success("2FA disabled successfully");
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      },
      onError: (err: any) => {
        toast.error(err.message || "Failed to disable 2FA");
      }
    });
  };

  if (isLoading || !user) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <PageHeader 
        title="Profile Settings" 
        description="Manage your account, security, and preferences."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-8 lg:col-span-1">
          {/* User Info Card */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardContent className="p-6">
              <div className="flex flex-col items-center text-center">
                <div className="w-24 h-24 rounded-full bg-secondary/50 border border-border flex items-center justify-center mb-4">
                  <User className="w-10 h-10 text-muted-foreground" />
                </div>
                <h2 className="text-xl font-bold">{user.firstName} {user.lastName}</h2>
                <p className="text-muted-foreground text-sm mb-4">@{user.username}</p>
                <div className="flex gap-2">
                  <StatusBadge status={user.kycStatus === 'APPROVED' ? 'APPROVED' : 'PENDING'} />
                  {user.twoFactorEnabled && (
                    <div className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-medium flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> 2FA On
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-8 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Email</span>
                  <span className="font-medium text-foreground">{user.email}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Member Since</span>
                  <span className="font-medium text-foreground">{format(new Date(user.createdAt), "MMM d, yyyy")}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Security Card */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                Two-Factor Auth
              </CardTitle>
              <CardDescription>
                Add an extra layer of security to your account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {user.twoFactorEnabled ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3 bg-success/10 border border-success/20 rounded-md">
                    <ShieldCheck className="w-5 h-5 text-success shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-medium text-success">2FA is Enabled</h4>
                      <p className="text-xs text-success/80 mt-0.5">Your account is protected.</p>
                    </div>
                  </div>
                  <Button variant="outline" className="w-full text-danger border-danger/50 hover:bg-danger/10 hover:text-danger" onClick={handleDisable2FA} disabled={disable2faMut.isPending}>
                    {disable2faMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShieldAlert className="w-4 h-4 mr-2" />}
                    Disable 2FA
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3 bg-warning/10 border border-warning/20 rounded-md">
                    <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-medium text-warning">2FA is Disabled</h4>
                      <p className="text-xs text-warning/80 mt-0.5">Your account is at risk.</p>
                    </div>
                  </div>
                  
                  <Dialog open={is2FADialogOpen} onOpenChange={setIs2FADialogOpen}>
                    <DialogTrigger asChild>
                      <Button className="w-full" onClick={() => !setupData && handleSetup2FA()}>
                        Set Up 2FA
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md bg-card border-border">
                      <DialogHeader>
                        <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
                        <DialogDescription>
                          Scan the QR code with your authenticator app.
                        </DialogDescription>
                      </DialogHeader>
                      
                      {setup2faMut.isPending ? (
                        <div className="py-12 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
                      ) : setupData ? (
                        <div className="space-y-6">
                          <div className="flex justify-center bg-white p-4 rounded-xl">
                            <img src={setupData.qrCode} alt="QR Code" className="w-48 h-48" />
                          </div>
                          <div className="text-center text-sm">
                            <p className="text-muted-foreground mb-1">Manual entry code:</p>
                            <code className="font-mono bg-secondary px-2 py-1 rounded text-primary">{setupData.secret}</code>
                          </div>
                          
                          <div className="space-y-3">
                            <label className="text-sm font-medium">Verify Code</label>
                            <div className="flex gap-2">
                              <Input 
                                placeholder="000000" 
                                className="font-mono text-center tracking-widest text-lg" 
                                maxLength={6}
                                value={verifyCode}
                                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                              />
                              <Button onClick={handleVerify2FA} disabled={verifyCode.length < 6 || verify2faMut.isPending}>
                                {verify2faMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Verify"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </DialogContent>
                  </Dialog>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-8">
          {/* Edit Profile */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update your personal details</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...profileForm}>
                <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={profileForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>First Name</FormLabel>
                          <FormControl>
                            <Input className="bg-background/50" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={profileForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Last Name</FormLabel>
                          <FormControl>
                            <Input className="bg-background/50" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={profileForm.control}
                    name="phoneNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone Number</FormLabel>
                        <FormControl>
                          <Input className="bg-background/50" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="pt-2">
                    <Button type="submit" disabled={updateProfileMut.isPending}>
                      {updateProfileMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Save Changes
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Change Password */}
          <Card className="bg-card/50 backdrop-blur-sm border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="w-5 h-5 text-primary" />
                Change Password
              </CardTitle>
              <CardDescription>Update your password to keep your account secure.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
                  <FormField
                    control={passwordForm.control}
                    name="currentPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Current Password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="••••••••" className="bg-background/50" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>New Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="••••••••" className="bg-background/50" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="••••••••" className="bg-background/50" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="pt-2">
                    <Button type="submit" variant="secondary" disabled={changePasswordMut.isPending}>
                      {changePasswordMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Update Password
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
