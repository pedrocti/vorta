import { useEffect } from "react";
import { useLocation } from "wouter";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { useVerify2fa, useGetMe } from "@workspace/api-client-react";
import { setToken, isAuthenticated, getToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";

const verifySchema = z.object({
  code: z.string().min(6, "Code must be 6 digits"),
});

type VerifyFormValues = z.infer<typeof verifySchema>;

export default function Verify2FA() {
  const [_, setLocation] = useLocation();
  const verifyMut = useVerify2fa();
  // Call getMe just to check if token exists, we handle the guard
  
  useEffect(() => {
    if (!isAuthenticated()) {
      setLocation("/login");
    }
  }, [setLocation]);

  const form = useForm<VerifyFormValues>({
    resolver: zodResolver(verifySchema),
    defaultValues: {
      code: "",
    },
  });

  const onSubmit = (data: VerifyFormValues) => {
    verifyMut.mutate(
      { data },
      {
        onSuccess: (res) => {
          setToken(res.token);
          toast.success("Verification successful");
          if (res.user.role === "ADMIN" || res.user.role === "SUPER_ADMIN") {
            setLocation("/admin");
          } else {
            setLocation("/dashboard");
          }
        },
        onError: (err: any) => {
          toast.error(err.message || "Invalid verification code");
          form.setValue("code", "");
        },
      }
    );
  };

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center bg-background p-4 sm:p-8">
      <div className="fixed inset-0 pointer-events-none opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 50% 0%, hsl(var(--primary) / 0.15) 0%, transparent 70%)' }} />
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-md bg-card/50 backdrop-blur-xl border border-border/50 rounded-2xl p-8 sm:p-10 shadow-2xl relative z-10 text-center"
      >
        <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-6">
          <ShieldCheck className="w-8 h-8 text-primary" />
        </div>
        
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Two-Factor Auth</h1>
          <p className="text-muted-foreground mt-2 text-sm">Enter the 6-digit code from your authenticator app.</p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 flex flex-col items-center">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <InputOTP maxLength={6} {...field}>
                      <InputOTPGroup className="gap-2">
                        {[0, 1, 2, 3, 4, 5].map((index) => (
                          <InputOTPSlot key={index} index={index} className="w-12 h-14 text-xl border-border bg-background/50 rounded-md" />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </FormControl>
                  <FormMessage className="mt-2 text-center" />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full h-12 text-base font-medium" disabled={verifyMut.isPending}>
              {verifyMut.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify Identity"}
            </Button>
          </form>
        </Form>
      </motion.div>
    </div>
  );
}
