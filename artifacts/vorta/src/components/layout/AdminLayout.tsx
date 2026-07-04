import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { AdminSidebar } from "./AdminSidebar";
import { AppFooter } from "./AppFooter";
import { MobileHeader } from "./MobileHeader";
import { SidebarProvider } from "@/components/ui/sidebar";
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
          <MobileHeader />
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
