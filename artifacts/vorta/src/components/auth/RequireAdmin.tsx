import { ReactNode } from "react";
import { Redirect } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { isAuthenticated } from "@/lib/auth";
import { Loader2 } from "lucide-react";

/**
 * Gate for admin-only pages. Redirects:
 *  - unauthenticated users to /login
 *  - authenticated non-admins to /dashboard
 * Shows a subtle loading state while the /me response resolves.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  if (!isAuthenticated()) return <Redirect to="/login" />;

  const { data: me, isLoading, isError } = useGetMe();

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background">
        <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" strokeWidth={1.75} />
      </div>
    );
  }

  if (isError || !me) return <Redirect to="/login" />;
  if (me.role !== "ADMIN" && me.role !== "SUPER_ADMIN") return <Redirect to="/dashboard" />;

  return <>{children}</>;
}
