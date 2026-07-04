import { useState } from "react";
import { Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { useForgotPassword } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { FormError } from "@/components/auth/FormError";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
});
type Values = z.infer<typeof schema>;

export default function ForgotPassword() {
  const resetMut = useForgotPassword();
  const [apiError, setApiError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = (values: Values) => {
    setApiError(null);
    resetMut.mutate(
      { data: values },
      {
        onSuccess: () => setSubmittedEmail(values.email),
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Could not send reset link. Please try again.";
          setApiError(msg);
        },
      }
    );
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[380px] space-y-8">
        <div className="flex flex-col items-center gap-6">
          <VortaLogo size="lg" />
          <div className="text-center space-y-1.5">
            <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
              {submittedEmail ? "Check your inbox" : "Reset your password"}
            </h1>
            <p className="text-[13px] text-muted-foreground max-w-[300px]">
              {submittedEmail
                ? "If an account exists for this email, we've sent a link to reset your password."
                : "Enter your email and we'll send you a link to reset it."}
            </p>
          </div>
        </div>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardContent className="p-6 space-y-5">
            {submittedEmail ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={2} />
                  <div className="min-w-0">
                    <p className="text-[12px] text-emerald-600 dark:text-emerald-400 font-medium">Link sent</p>
                    <p className="text-[11px] text-muted-foreground truncate">{submittedEmail}</p>
                  </div>
                </div>
                <div className="text-[12px] text-muted-foreground leading-relaxed space-y-2">
                  <p>The link expires in 30 minutes. If you don't see it in a few minutes, check your spam folder.</p>
                </div>
                <Button
                  variant="outline"
                  className="w-full h-11"
                  onClick={() => {
                    setSubmittedEmail(null);
                    form.reset();
                  }}
                >
                  Send to a different email
                </Button>
              </div>
            ) : (
              <>
                <FormError message={apiError} />
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-medium tracking-tight">Email</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" strokeWidth={1.75} />
                              <Input
                                placeholder="name@example.com"
                                type="email"
                                autoComplete="email"
                                className="bg-background/50 h-11 pl-9"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" className="w-full h-11 font-medium" disabled={resetMut.isPending}>
                      {resetMut.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Send reset link"
                      )}
                    </Button>
                  </form>
                </Form>
              </>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
