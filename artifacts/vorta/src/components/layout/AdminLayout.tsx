import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { AdminSidebar } from "./AdminSidebar";
import { AppFooter } from "./AppFooter";
import { Link } from "wouter";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { isAuthenticated } from "@/lib/auth";
import { useGetMe } from "@workspace/api-client-react";

interface AdminLayoutProps {
  children: ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const [_, setLocation] = useLocation();
  const { data: user, isLoading } = useGetMe();

  useEffect(() => {
    if (!isAuthenticated()) {
      setLocation("/login");
    }
  }, [setLocation]);

  useEffect(() => {
    if (!isLoading && user && user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") {
      setLocation("/dashboard");
    }
  }, [user, isLoading, setLocation]);

  if (!isAuthenticated() || isLoading) return null;
  if (user && user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") return null;

  return (
    <SidebarProvider>
      <div className="min-h-[100dvh] bg-background text-foreground flex w-full selection:bg-primary/30">
        <AdminSidebar />
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <header className="md:hidden sticky top-0 z-40 h-14 bg-background/85 backdrop-blur-xl border-b border-border px-4 flex items-center gap-3">
            <SidebarTrigger className="w-9 h-9 rounded-md hover:bg-muted/60 -ml-1" />
            <Link href="/admin" className="flex-1">
              <VortaLogo size="sm" />
            </Link>
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase tracking-[0.15em] font-semibold text-muted-foreground/80 border border-border/60 rounded-full px-2 py-0.5">
                Admin
              </span>
              <ThemeToggle />
            </div>
          </header>
          <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12">
            <div className="max-w-7xl mx-auto w-full">
              {children}
              <AppFooter />
            </div>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
