import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { AppSidebar } from "./AppSidebar";
import { MobileNav } from "./MobileNav";
import { SidebarProvider } from "@/components/ui/sidebar";
import { isAuthenticated } from "@/lib/auth";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [_, setLocation] = useLocation();

  useEffect(() => {
    if (!isAuthenticated()) {
      setLocation("/login");
    }
  }, [setLocation]);

  if (!isAuthenticated()) return null;

  return (
    <SidebarProvider>
      <div className="min-h-[100dvh] bg-background text-foreground flex w-full selection:bg-primary/30">
        <AppSidebar />
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <div className="flex-1 overflow-y-auto pb-20 md:pb-0 p-4 md:p-8 lg:p-12">
            <div className="max-w-6xl mx-auto w-full">
              {children}
            </div>
          </div>
        </main>
        <MobileNav />
      </div>
    </SidebarProvider>
  );
}
