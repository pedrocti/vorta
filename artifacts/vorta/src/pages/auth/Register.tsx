import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, ArrowRight } from "lucide-react";
import { useRegister } from "@workspace/api-client-react";
import { setToken } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { PasswordField, passwordMeetsRequirements } from "@/components/auth/PasswordField";
import { FormError } from "@/components/auth/FormError";

const schema = z
  .object({
    firstName: z.string().min(1, "First name required"),
    lastName: z.string().min(1, "Last name required"),
    username: z
      .string()
      .min(3, "At least 3 characters")
      .max(24, "Max 24 characters")
      .regex(/^[a-zA-Z0-9_.-]+$/, "Letters, numbers, and . _ - only"),
    email: z.string().email("Enter a valid email address"),
    password: z.string().refine(passwordMeetsRequirements, {
      message: "Password does not meet requirements",
    }),
    confirmPassword: z.string(),
    agreeToTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the terms" }) }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords must match",
    path: ["confirmPassword"],
  });
type Values = z.infer<typeof schema>;

export default function Register() {
  const [, setLocation] = useLocation();
  const registerMut = useRegister();
  const [apiError, setApiError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: "",
      lastName: "",
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      agreeToTerms: false as unknown as true,
    },
  });

  const password = form.watch("password");

  const onSubmit = (values: Values) => {
    setApiError(null);
    const { confirmPassword: _c, agreeToTerms: _t, ...payload } = values;
    registerMut.mutate(
      { data: payload },
      {
        onSuccess: (res) => {
          if (res?.token) {
            setToken(res.token);
            setLocation("/dashboard");
          }
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Registration failed. Please try again.";
          setApiError(msg);
        },
      }
    );
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[420px] space-y-8">
        <div className="flex flex-col items-center gap-6">
          <VortaLogo size="lg" />
          <div className="text-center space-y-1.5">
            <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
              Create your account
            </h1>
            <p className="text-[13px] text-muted-foreground">
              Get access to Vorta's full suite of financial tools.
            </p>
          </div>
        </div>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardContent className="p-6 space-y-5">
            <FormError message={apiError} />

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium tracking-tight">First name</FormLabel>
                        <FormControl>
                          <Input placeholder="Ada" autoComplete="given-name" className="bg-background/50 h-11" {...field} />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium tracking-tight">Last name</FormLabel>
                        <FormControl>
                          <Input placeholder="Lovelace" autoComplete="family-name" className="bg-background/50 h-11" {...field} />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium tracking-tight">Username</FormLabel>
                      <FormControl>
                        <Input placeholder="adalovelace" autoComplete="username" className="bg-background/50 h-11" {...field} />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium tracking-tight">Email</FormLabel>
                      <FormControl>
                        <Input placeholder="name@example.com" type="email" autoComplete="email" className="bg-background/50 h-11" {...field} />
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
                      <FormLabel className="text-[11px] font-medium tracking-tight">Password</FormLabel>
                      <FormControl>
                        <PasswordField
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          autoComplete="new-password"
                          placeholder="At least 10 characters"
                          showStrength
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium tracking-tight">Confirm password</FormLabel>
                      <FormControl>
                        <PasswordField
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          autoComplete="new-password"
                          placeholder="Repeat your password"
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="agreeToTerms"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-start gap-2.5 pt-1">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            className="mt-0.5"
                          />
                        </FormControl>
                        <div className="space-y-1">
                          <label className="text-[12px] text-muted-foreground leading-relaxed cursor-pointer" onClick={() => field.onChange(!field.value)}>
                            I agree to Vorta's{" "}
                            <Link href="/terms" className="text-primary hover:underline">Terms</Link>{" "}
                            and{" "}
                            <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
                          </label>
                          <FormMessage className="text-[11px]" />
                        </div>
                      </div>
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full h-11 font-medium"
                  disabled={registerMut.isPending || !passwordMeetsRequirements(password)}
                >
                  {registerMut.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Create account
                      <ArrowRight className="w-4 h-4 ml-1.5" strokeWidth={2} />
                    </>
                  )}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <p className="text-center text-[12.5px] text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="text-primary hover:underline font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
