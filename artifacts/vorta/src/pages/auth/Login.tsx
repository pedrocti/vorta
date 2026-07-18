import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, ArrowRight } from "lucide-react";
import { useLogin } from "@workspace/api-client-react";
import { setToken } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { PasswordField } from "@/components/auth/PasswordField";
import { FormError } from "@/components/auth/FormError";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password required"),
});
type Values = z.infer<typeof schema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const loginMut = useLogin();
  const [apiError, setApiError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = (values: Values) => {
    setApiError(null);
    loginMut.mutate(
      { data: values },
      {
        onSuccess: (res) => {
          if (res?.requiresTwoFactor) {
            setLocation(`/verify-2fa?token=${encodeURIComponent(res.tempToken ?? "")}`);
            return;
          }
          if (res?.token) {
            setToken(res.token);
            const dest = res.user?.role === "ADMIN" ? "/admin" : "/dashboard";
            setLocation(dest);
          }
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Sign-in failed. Please try again.";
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
              Sign in to Vorta
            </h1>
            <p className="text-[13px] text-muted-foreground">
              Enter your credentials to access your account.
            </p>
          </div>
        </div>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardContent className="p-6 space-y-5">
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
                        <Input
                          placeholder="name@example.com"
                          type="email"
                          autoComplete="email"
                          className="bg-background/50 h-11"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-[11px] font-medium tracking-tight">Password</FormLabel>
                        <Link
                          href="/forgot-password"
                          className="text-[11px] text-muted-foreground hover:text-primary transition-colors"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <FormControl>
                        <PasswordField
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          autoComplete="current-password"
                          placeholder="Your password"
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full h-11 font-medium"
                  disabled={loginMut.isPending}
                >
                  {loginMut.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Sign in
                      <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} />
                    </>
                  )}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <p className="text-center text-[12.5px] text-muted-foreground">
          New to Vorta?{" "}
          <Link href="/register" className="text-primary hover:underline font-medium">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
